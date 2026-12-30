import React,{createContext,useContext,useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore,type ReactNode} from 'react';
import {ActivityIndicator,Animated,Modal,PanResponder,Easing,Platform} from 'react-native';
import {createSheetStack} from './sheetStack';
import {createSheetMotion,SHEET_NATIVE_DRIVER,sheetWantsDrag} from './sheetMotion';
import {SheetSurface} from './SheetSurface';
import {KeyboardScroll} from './KeyboardScroll';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Text,View,Pressable,TextInput,usePresentation} from './nativeTheme';

export type AlertKind='notice'|'warning'|'error'|'progress';
type Choice={text:string;style?:'default'|'cancel'|'destructive';onPress?:()=>void;selected?:boolean};
type Message={title:string;message:string;choices:Choice[];kind?:AlertKind};
let nextMessageId=0;
let present:((message:Message)=>void)|undefined;
/** Active Android app's single choice/confirmation channel. Closing never
 * invokes a choice. Native permission/OS dialogs are unaffected. */
export function showAlfredMessage(title:string,message:string,choices:Choice[]=[{text:'Fermer',style:'cancel'}]){
 present?.({title,message,choices});
}
type SheetProps={title?:string;editableTitle?:{value:string;set:(v:string)=>void;placeholder:string};children:ReactNode;close:()=>void;dismissible?:boolean};
type SheetEntry=SheetProps&{id:number};
let nextSheetId=0;
const sheetStore=()=>createSheetStack<SheetEntry>();
const SheetContext=createContext<ReturnType<typeof sheetStore>|null>(null);
/** One native modal; prior layers retain their mounted drafts when a message or
 * confirmation covers them. The controller never commits on dismissal. */
export function AlfredSheets({children}:{children:ReactNode}){
 const store=useRef<ReturnType<typeof sheetStore>|null>(null);if(!store.current)store.current=sheetStore();
 return <SheetContext.Provider value={store.current}>{children}<SheetOutlet store={store.current}/></SheetContext.Provider>;
}
export function BottomSheet(props:SheetProps){
 const store=useContext(SheetContext),idRef=useRef<number|null>(null);if(idRef.current===null)idRef.current=++nextSheetId;const id=idRef.current;
 useLayoutEffect(()=>{if(!store)return;store.put({...props,id});});
 useLayoutEffect(()=>()=>{store?.drop(id)},[store,id]);
 return null;
}
function SheetOutlet({store}:{store:ReturnType<typeof sheetStore>}){
 const entries=useSyncExternalStore(store.subscribe,store.snapshot,store.snapshot);
 const top=entries.at(-1),dismiss=useRef<(()=>void)|null>(null);
 if(!top)return null;
 return <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={()=>dismiss.current?.()}>
  <View style={{flex:1}}>{entries.map(e=><SheetLayer key={e.id} {...e} active={e.id===top.id} isTop={()=>store.snapshot().at(-1)?.id===e.id} dismiss={dismiss}/>)}</View>
 </Modal>;
}
function SheetLayer({title,editableTitle,children,close,dismissible=true,active,isTop,dismiss}:SheetProps&{active:boolean;isTop:()=>boolean;dismiss:React.RefObject<(()=>void)|null>}){
 const {reduceMotion}=usePresentation(),insets=useSafeAreaInsets(),offset=useRef(new Animated.Value(400)).current;
 const titleRef=useRef<React.ElementRef<typeof import('react-native').TextInput>>(null);
 const latest=useRef({close,dismissible,reduceMotion,isTop});latest.current={close,dismissible,reduceMotion,isTop};
 const motionRef=useRef<ReturnType<typeof createSheetMotion>|null>(null);
 if(!motionRef.current)motionRef.current=createSheetMotion({
  stop:()=>offset.stopAnimation(),
  move:y=>offset.setValue(y),
  animate:(kind,complete)=>{
   const reduced=latest.current.reduceMotion;
   const animation=kind==='settle'&&!reduced
    ?Animated.spring(offset,{toValue:0,useNativeDriver:SHEET_NATIVE_DRIVER})
    :Animated.timing(offset,{toValue:kind==='close'?700:0,duration:reduced?0:kind==='close'?170:230,easing:kind==='close'?Easing.in(Easing.quad):Easing.out(Easing.cubic),useNativeDriver:SHEET_NATIVE_DRIVER});
   animation.start(({finished})=>complete(finished));
  },
 },{isTop:()=>latest.current.isTop(),dismissible:()=>latest.current.dismissible,close:()=>latest.current.close()});
 const motion=motionRef.current,finish=motion.dismiss;
 const [sheetEpoch,setSheetEpoch]=useState(0),nativeEpoch=useRef(0);
 useLayoutEffect(()=>{if(!active)return;dismiss.current=finish;const epoch=++nativeEpoch.current;setSheetEpoch(epoch);motion.activate();
  return ()=>{if(dismiss.current===finish)dismiss.current=null;motion.deactivate();};
 },[active,dismiss,motion,finish]);
 const pan=useRef(PanResponder.create({
  onMoveShouldSetPanResponderCapture:(_,g)=>motion.canDrag()&&sheetWantsDrag(g.dx,g.dy,g.numberActiveTouches),
  onPanResponderGrant:motion.begin,
  onPanResponderTerminationRequest:()=>true,
  onPanResponderMove:(_,g)=>{if(g.numberActiveTouches>1)motion.cancel();else motion.move(g.dy)},
  onPanResponderRelease:(_,g)=>motion.release(g.dy,g.vy),
  onPanResponderTerminate:motion.cancel,
 })).current;
 return <View style={{position:'absolute',top:0,left:0,right:0,bottom:0,justifyContent:'flex-end',display:active?'flex':'none'}} accessibilityElementsHidden={!active} importantForAccessibility={active?'auto':'no-hide-descendants'}>
    <Pressable accessibilityRole="button" accessibilityLabel="Fermer le panneau" disabled={!dismissible} onPress={finish} style={{position:'absolute',top:0,left:0,right:0,bottom:0,backgroundColor:'rgba(0,0,0,0.58)'}}/>
    <Animated.View style={{transform:[{translateY:offset}],maxHeight:'88%'}}>
     <SheetSurface collapsable={false} style={{maxHeight:'100%',flexShrink:1}} sheetEnabled={active&&dismissible} sheetEpoch={sheetEpoch} onAlfredSheet={e=>{if(e.nativeEvent.epoch===nativeEpoch.current&&latest.current.isTop())finish();}}>
     <View accessibilityViewIsModal style={{backgroundColor:'#242435',borderTopLeftRadius:28,borderTopRightRadius:28,borderWidth:1,borderColor:'#3e3d50',maxHeight:'100%',flexShrink:1,paddingHorizontal:20,paddingBottom:Math.max(20,insets.bottom+12),gap:12}}>
      <View style={{marginHorizontal:-20,gap:4}}><View {...(Platform.OS==='android'?{}:pan.panHandlers)} collapsable={false} style={{height:44,alignItems:'center',justifyContent:'center'}}><View style={{width:36,height:4,borderRadius:3,backgroundColor:'#64647d'}}/></View><View {...(Platform.OS!=='android'&&!editableTitle?pan.panHandlers:{})} style={{paddingHorizontal:20,paddingBottom:8,flexDirection:'row',alignItems:'center',gap:10,minHeight:52}}>{editableTitle?<><TextInput ref={titleRef} accessibilityLabel={editableTitle.placeholder} placeholder={editableTitle.placeholder} value={editableTitle.value} onChangeText={editableTitle.set} editable={dismissible} style={{flex:1,fontWeight:'700',fontSize:21,minHeight:44}}/><Pressable accessibilityRole="button" accessibilityLabel="Modifier le nom" onPress={()=>titleRef.current?.focus()} style={{minWidth:44,minHeight:44,justifyContent:'center',alignItems:'center'}}><Text style={{fontSize:20}}>✎</Text></Pressable></>:!!title&&<Text accessibilityRole="header" style={{flex:1,fontWeight:'700',fontSize:21}}>{title}</Text>}</View></View>
      <KeyboardScroll keyboardShouldPersistTaps="handled" style={{flexGrow:0,flexShrink:1}} contentContainerStyle={{gap:12,paddingBottom:4}}>{children}</KeyboardScroll>
     </View>
     </SheetSurface>
    </Animated.View>
  </View>;
}
function SheetButton({text,run,destructive=false,selected=false}:{text:string;run:()=>void;destructive?:boolean;selected?:boolean}){
 return <Pressable accessibilityRole="button" accessibilityState={{selected}} onPress={run} style={{alignSelf:'stretch',alignItems:'center',justifyContent:'center',minHeight:48,borderRadius:24,backgroundColor:selected?'#292843':'#222238',borderColor:selected?'#818cf8':'#3e3d50',borderWidth:1}}><Text style={{color:destructive?'#f87171':'#a5b4fc',fontWeight:'700'}}>{text}</Text></Pressable>;
}
export function AlertPanel({kind,message,close}:{kind:AlertKind;message:string;close:()=>void}){
 const {light}=usePresentation(),error=kind==='error',warning=kind==='warning',progress=kind==='progress',color=error?(light?'#b91c1c':'#f87171'):warning?(light?'#92400e':'#fbbf24'):light?'#047857':'#34d399';
 return <BottomSheet title={warning?'Synchronisation avec avertissement':undefined} close={close} dismissible={!progress}>
 <View accessibilityLiveRegion={error?'assertive':'polite'} style={{alignItems:'center',gap:12}}>
 {progress?<ActivityIndicator color={light?'#4338ca':'#818cf8'} size="small"/>:<Text accessibilityLabel={error?'Erreur':warning?'Avertissement':'Confirmation'} style={{color,fontSize:32,fontWeight:'700',lineHeight:42}}>{error?'×':warning?'!':'✓'}</Text>}
 <Text accessibilityRole={error?'alert':undefined} style={{textAlign:'center',fontWeight:'600',lineHeight:21}}>{message}</Text>
 </View>
 {!progress&&<SheetButton text="Fermer le message" run={close}/>}
 </BottomSheet>;
}
/** A single host arbitrates interactive choices over transient feedback. */
export function AlfredMessageHost({feedback}:{feedback?:ReactNode}){
 const [dialog,setDialog]=useState<(Message&{id:number})|null>(null),current=useRef<number|null>(null);
 useEffect(()=>{present=m=>{const id=++nextMessageId;current.current=id;setDialog({...m,id});};return ()=>{present=undefined;current.current=null;};},[]);
 if(!dialog)return <>{feedback}</>;
 const close=()=>{if(current.current!==dialog.id)return;current.current=null;setDialog(null);};
 return <BottomSheet key={dialog.id} title={dialog.title} close={close}>
  {!!dialog.message&&<Text style={{textAlign:'center',lineHeight:22}}>{dialog.message}</Text>}
  {dialog.choices.filter(choice=>choice.style!=='cancel'||!!choice.onPress).map((choice,i)=><SheetButton key={i} text={choice.text} destructive={choice.style==='destructive'} selected={choice.selected} run={()=>{if(current.current!==dialog.id)return;close();choice.onPress?.();}}/>)}
 </BottomSheet>;
}
