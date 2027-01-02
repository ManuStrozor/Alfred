import React,{useEffect,useRef,useState,type ReactNode} from 'react';
import {Animated,AppState,Easing,PanResponder,ScrollView,useWindowDimensions,type GestureResponderEvent,type PanResponderGestureState} from 'react-native';
import {BottomSheet} from './AlertPanel';
import {ListRow} from './components';
import {Icon} from './PocketIcons';
import {View,Text,usePresentation} from './nativeTheme';
import {usePageReducedMotion} from './PageTransition';
import {dragPocket,pocketSlots,pocketEdgeScroll,reconcilePocketOrder,relocatePocket,sameOrder,type PocketSlots} from './pocketOrder';

type Item={p:{id:string;name:string}};
export type PocketOrderPanelProps<T extends Item>={accountName:string;rows:readonly T[];grouped?:boolean;saving:boolean;close:()=>void;persist:(before:readonly string[],next:readonly string[])=>Promise<boolean>;renderContent:(row:T)=>ReactNode};
type Drag={id:string;ids:string[];slots:PocketSlots;startFinger:number;startScroll:number;desiredScroll:number;dy:number;next:string[];targets:Record<string,number>};
type GripProps={id:string;name:string;index:number;count:number;disabled:boolean;light:boolean;begin:(id:string,e:GestureResponderEvent)=>void;move:(id:string,g:PanResponderGestureState)=>void;release:(id:string,g:PanResponderGestureState)=>void;cancel:(id:string)=>void;adjust:(id:string,delta:number)=>void;canStart:(id:string)=>boolean};
const GRIP_SIZE=44;
function Grip(props:GripProps){
 const latest=useRef(props);latest.current=props;
 const pan=useRef(PanResponder.create({
  onStartShouldSetPanResponder:()=>latest.current.canStart(latest.current.id),
  onPanResponderGrant:e=>latest.current.begin(latest.current.id,e),
  onPanResponderMove:(_,g)=>latest.current.move(latest.current.id,g),
  onPanResponderRelease:(_,g)=>latest.current.release(latest.current.id,g),
  onPanResponderTerminationRequest:()=>false,
  onPanResponderTerminate:()=>latest.current.cancel(latest.current.id),
  onShouldBlockNativeResponder:()=>true,
 })).current;
 const {index,count,disabled,id}=props;
 return <View collapsable={false} accessible accessibilityRole="adjustable" accessibilityLabel={'Réorganiser '+props.name} accessibilityHint="Glisse la poignée ou utilise les actions Monter et Descendre." accessibilityValue={{min:1,max:count,now:index+1}} accessibilityState={{disabled}}
  accessibilityActions={disabled?[]:[...(index>0?[{name:'decrement',label:'Monter'}]:[]),...(index<count-1?[{name:'increment',label:'Descendre'}]:[])]}
  onAccessibilityAction={e=>{if(!disabled){if(e.nativeEvent.actionName==='decrement'&&index>0)props.adjust(id,-1);if(e.nativeEvent.actionName==='increment'&&index<count-1)props.adjust(id,1);}}}
  {...pan.panHandlers} style={{width:GRIP_SIZE,minHeight:GRIP_SIZE,alignItems:'center',justifyContent:'center',opacity:disabled?.45:1}}>
  <View pointerEvents="none"><Icon name="menu" size={22} color={props.light?'#475569':'#a3a3b8'}/></View>
 </View>;
}

/** Dedicated reordering mode. The normal account list sits inside two native
 * scroll/pull surfaces, so moving a row there could page accounts or trigger
 * a bank refresh. Here only the bounded local list scrolls; the modal handle
 * and pocket grips own distinct gestures. All three common dismissal methods
 * save the accumulated draft exactly once, or leave it open to retry. */
export function PocketOrderPanel<T extends Item>(props:PocketOrderPanelProps<T>){
 const {light,reduceMotion}=usePresentation(),reduced=usePageReducedMotion(!!reduceMotion),{height}=useWindowDimensions();
 const limit=Math.max(100,Math.floor(height*.6));
 const ids=props.rows.map(row=>row.p.id),signature=JSON.stringify(ids),data=new Map(props.rows.map(row=>[row.p.id,row]));
 const [draft,setDraft]=useState<string[]|null>(null),[active,setActive]=useState<string|null>(null),[working,setWorking]=useState(false),[error,setError]=useState('');
 const ordered=draft?reconcilePocketOrder(ids,draft):ids;
 const base=useRef([...ids]),draftRef=useRef<string[]|null>(null);
 const orderedSignature=JSON.stringify(ordered);
 const scroll=useRef<ScrollView>(null),offset=useRef(0),viewport=useRef(0),content=useRef(0);
 const heights=useRef(new Map<string,number>()),translations=useRef(new Map<string,Animated.Value>()),drag=useRef<Drag|null>(null),pulse=useRef<ReturnType<typeof setInterval>|null>(null),inFlight=useRef(false),mounted=useRef(true);
 const current=useRef({props,ordered,signature,reduced});current.current={props,ordered,signature,reduced};
 const animatedValue=(id:string)=>{let value=translations.current.get(id);if(!value){value=new Animated.Value(0);translations.current.set(id,value);}return value;};
 const stopPulse=()=>{if(pulse.current){clearInterval(pulse.current);pulse.current=null;}};
 const resetTransforms=()=>{for(const value of translations.current.values()){value.stopAnimation();value.setValue(0);}};
 const editDraft=(next:string[]|null)=>{
  draftRef.current=next;setDraft(next);
  current.current.ordered=next?reconcilePocketOrder(current.current.props.rows.map(row=>row.p.id),next):current.current.props.rows.map(row=>row.p.id);
 };
 const clearDrag=()=>{const was=drag.current;drag.current=null;stopPulse();resetTransforms();scroll.current?.setNativeProps({scrollEnabled:true});if(was&&mounted.current)setActive(null);return was;};
 const cancel=(id?:string)=>{if(!id||drag.current?.id===id)clearDrag();};
 useEffect(()=>{mounted.current=true;const sub=AppState.addEventListener('change',state=>{if(state!=='active')cancel();});return ()=>{mounted.current=false;sub.remove();stopPulse();drag.current=null;for(const value of translations.current.values())value.stopAnimation();};},[]);
 // Imports may add/remove pockets while editing. Cancel only the held row,
 // preserve completed draft moves, and append new pockets without silently
 // discarding the user's reorder. External reordering is surfaced for review.
 useEffect(()=>{
  cancel();const previous=base.current;
  if(sameOrder(previous,ids))return;
  const common=new Set(ids.filter(id=>previous.includes(id))),changed=!sameOrder(previous.filter(id=>common.has(id)),ids.filter(id=>common.has(id)));
  base.current=[...ids];
  if(draftRef.current){const next=reconcilePocketOrder(ids,draftRef.current);editDraft(sameOrder(ids,next)?null:next);if(changed&&!inFlight.current&&!sameOrder(ids,next))setError('L’ordre a changé. Vérifie la liste avant de fermer.');}
 },[signature]);
 useEffect(()=>{const keep=new Set(ordered);for(const id of heights.current.keys())if(!keep.has(id))heights.current.delete(id);for(const [id,value] of translations.current)if(!keep.has(id)){value.stopAnimation();translations.current.delete(id);}},[orderedSignature]);
 useEffect(()=>{if(props.saving&&drag.current)cancel();},[props.saving]);
 useEffect(()=>{if(drag.current)cancel();},[limit]);
 const canStart=(id:string)=>!current.current.props.saving&&!inFlight.current&&!drag.current&&current.current.ordered.length>1&&current.current.ordered.includes(id)&&viewport.current>0&&pocketSlots(current.current.ordered,heights.current)!==null;
 const applyPosition=(dy:number)=>{
  const d=drag.current;if(!d)return;d.dy=dy;
  const {order,offsets}=dragPocket(d.ids,d.slots,d.id,dy+d.desiredScroll-d.startScroll);d.next=order;
  for(const id of d.ids){const target=offsets[id]??0,value=animatedValue(id);
   if(id===d.id){value.setValue(target);continue;}
   if(d.targets[id]===target)continue;
   value.stopAnimation();if(current.current.reduced)value.setValue(target);else Animated.timing(value,{toValue:target,duration:145,easing:Easing.out(Easing.cubic),useNativeDriver:true,isInteraction:false}).start();
  }d.targets=offsets;
 };
 const tick=()=>{
  const d=drag.current;if(!d)return;
  const speed=pocketEdgeScroll(d.startFinger+d.dy,viewport.current),max=Math.max(0,content.current-viewport.current),next=Math.max(0,Math.min(max,d.desiredScroll+speed));
  if(next!==d.desiredScroll){d.desiredScroll=next;scroll.current?.scrollTo({y:next,animated:false});applyPosition(d.dy);}
 };
 const begin=(id:string,e:GestureResponderEvent)=>{
  if(!canStart(id))return;
  const order=[...current.current.ordered],slots=pocketSlots(order,heights.current),slot=slots?.[id];if(!slots||!slot)return;
  const local=e.nativeEvent.locationY,startScroll=offset.current;
  // The grip is vertically centered in the row; all slots include the 6dp
  // lower gap. Gesture dy is relative to the original touch even while the
  // underlying list is scrolled programmatically.
  const startFinger=slot.top-startScroll+(slot.height-6-GRIP_SIZE)/2+(Number.isFinite(local)?Math.max(0,Math.min(GRIP_SIZE,local)):GRIP_SIZE/2);
  drag.current={id,ids:order,slots,startFinger,startScroll,desiredScroll:startScroll,dy:0,next:order,targets:{}};
  setActive(id);scroll.current?.setNativeProps({scrollEnabled:false});pulse.current=setInterval(tick,35);
 };
 const move=(id:string,g:PanResponderGestureState)=>{if(drag.current?.id!==id)return;if(g.numberActiveTouches>1){cancel(id);return;}applyPosition(g.dy);};
 const applyDraft=(next:readonly string[])=>{
  if(inFlight.current||current.current.props.saving)return;
  const now=current.current.ordered;if(sameOrder(now,next))return;
  const updated=[...next];setError('');editDraft(sameOrder(base.current,updated)?null:updated);
 };
 const beforeDismiss=():boolean|Promise<boolean>=>{
  if(inFlight.current||current.current.props.saving||drag.current)return false;
  if(!draftRef.current)return true;
  const latest=current.current.props,canonical=latest.rows.map(row=>row.p.id),before=[...base.current],next=draftRef.current?reconcilePocketOrder(canonical,draftRef.current):canonical;
  // The persisted base is reconciled when the account rows change. If a render
  // arrives just before its effect, compare the live membership as well.
  const expected=reconcilePocketOrder(canonical,before);
  if(sameOrder(expected,next))return true;
  inFlight.current=true;setWorking(true);setError('');
  return (async()=>{
   try{
    const ok=await latest.persist(expected,next);
    if(ok){base.current=[...next];return true;}
    if(mounted.current)setError('Ordre non enregistré. Réessaie de fermer le panneau.');return false;
   }catch{if(mounted.current)setError('Ordre non enregistré. Réessaie de fermer le panneau.');return false;}
   finally{inFlight.current=false;if(mounted.current)setWorking(false);}
  })();
 };
 const release=(id:string,g:PanResponderGestureState)=>{
  if(drag.current?.id!==id)return;applyPosition(g.dy);const d=clearDrag();if(d)applyDraft(d.next);
 };
 const adjust=(id:string,delta:number)=>{const a=current.current.ordered,index=a.indexOf(id);if(index>=0&&!drag.current)applyDraft(relocatePocket(a,id,index+delta));};
 const busy=props.saving||working;
 return <BottomSheet title={'Réorganiser · '+props.accountName} close={props.close} dismissible={!active} beforeDismiss={beforeDismiss} ownScroll fixedContent={<View style={{gap:4}}>
  <Text style={{textAlign:'center',fontSize:13,color:'#b0b0c2'}}>Glisse les poignées pour réorganiser tes pochettes.{props.grouped?' Le tri des pochettes terminées reste appliqué.':''}</Text>
  {!!error&&<Text accessibilityRole="alert" style={{color:'#f87171',textAlign:'center'}}>{error}</Text>}
  {working&&<Text accessibilityLiveRegion="polite" style={{textAlign:'center',fontSize:13}}>Enregistrement…</Text>}
 </View>}>
  <ScrollView ref={scroll} nestedScrollEnabled scrollEnabled={!active} style={{maxHeight:limit,flexGrow:0,flexShrink:1,minHeight:0}} removeClippedSubviews={false} keyboardShouldPersistTaps="handled" scrollEventThrottle={16} onLayout={e=>{const h=e.nativeEvent.layout.height;if(viewport.current!==h&&drag.current)cancel();viewport.current=h;}} onContentSizeChange={(_,h)=>{content.current=h;}} onScroll={e=>{offset.current=e.nativeEvent.contentOffset.y;}}>
   {ordered.map((id,i)=>{const item=data.get(id)!;return <Animated.View key={id} onLayout={e=>{const h=e.nativeEvent.layout.height,old=heights.current.get(id);if(h!==old&&h>0){if(drag.current&&old!==undefined)cancel();heights.current.set(id,h);}}} style={{paddingBottom:6,zIndex:active===id?10:0,transform:[{translateY:animatedValue(id)}]}}>
    <View style={[{borderRadius:12,paddingHorizontal:3,backgroundColor:light?'#ffffff':'#242435'},active===id&&{backgroundColor:light?'#f8fafc':'#2c2c42',elevation:7,shadowColor:'#000',shadowOpacity:.22,shadowRadius:8,shadowOffset:{width:0,height:3}}]}>
     <ListRow>{props.renderContent(item)}<Grip id={id} name={item.p.name} index={i} count={ordered.length} disabled={busy} light={light} begin={begin} move={move} release={release} cancel={cancel} adjust={adjust} canStart={canStart}/></ListRow>
    </View>
   </Animated.View>;})}
  </ScrollView>
 </BottomSheet>;
}
