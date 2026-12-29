import React,{useEffect,useMemo,useRef} from 'react';
import {Animated,PanResponder,StyleSheet,type PressableProps} from 'react-native';
import {View,Pressable,usePresentation} from './nativeTheme';
import {useCarouselRowGesture} from './AccountCarousel';
import {Icon,type IconName} from './PocketIcons';
import {shouldSwipe,swipeOffset,swipeShouldOpen,SWIPE_WIDTH} from './swipeGesture';
type Action={name:string;label:string;icon:IconName;run:()=>void;color?:string};
type Props={children:React.ReactElement<PressableProps>;open:boolean;setOpen:(open:boolean)=>void;edit?:()=>void;remove?:()=>void;editLabel?:string;removeLabel?:string;disabled?:boolean;tapToReveal?:boolean;extra?:Action};
/** The strip is the only action surface, including when a tap reveals it.
 * Actions are explicit presses; gestures never execute a destructive action. */
export function SwipeRow({children,open,setOpen,edit,remove,editLabel='Modifier',removeLabel='Supprimer',disabled,tapToReveal=false,extra}:Props){
 const {reduceMotion}=usePresentation(),ownCarousel=useCarouselRowGesture();
 const actions:Action[]=[...(edit?[{name:'edit',label:editLabel,icon:'edit' as const,run:edit}]:[]),...(remove?[{name:'remove',label:removeLabel,icon:'close' as const,color:'#f87171',run:remove}]:[]),...(extra?[extra]:[])];
 const width=tapToReveal?actions.length*50:SWIPE_WIDTH;
 const enabled=!disabled&&actions.length>0;
 const x=useRef(new Animated.Value(open&&enabled?-width:0)).current;
 const dragging=useRef(false);
 const release=(next:boolean)=>{ownCarousel(false);dragging.current=false;const visible=next&&enabled;setOpen(visible);if(reduceMotion)x.setValue(visible?-width:0);else Animated.spring(x,{toValue:visible?-width:0,useNativeDriver:true,speed:30,bounciness:0}).start();};
 useEffect(()=>{if(!dragging.current){if(reduceMotion)x.setValue(open&&enabled?-width:0);else Animated.timing(x,{toValue:open&&enabled?-width:0,duration:150,useNativeDriver:true}).start();}},[open,enabled,x,width,reduceMotion]);
 const pan=useMemo(()=>PanResponder.create({
  onMoveShouldSetPanResponderCapture:(_,g)=>enabled&&shouldSwipe(g.dx,g.dy)&&(open||g.dx<0),
  onPanResponderGrant:()=>{dragging.current=true;x.stopAnimation();},
  onPanResponderMove:(_,g)=>x.setValue(swipeOffset(open,g.dx,width)),
  onPanResponderRelease:(_,g)=>release(swipeShouldOpen(open,g.dx,g.vx,width)),
  onPanResponderTerminate:()=>release(open),
  onPanResponderTerminationRequest:()=>true,
 }),[enabled,open,setOpen,x,width,reduceMotion]);
 const act=(fn:()=>void)=>{release(false);fn();};
 const button=(a:Action)=><Pressable key={a.name} accessibilityRole="button" accessibilityLabel={a.label} accessibilityState={{disabled:!!disabled}} disabled={disabled} onPress={()=>act(a.run)} style={[styles.button,{backgroundColor:a.name==='remove'?'#403222':'#292843'}]}><Icon name={a.icon} color={a.color??'#a5b4fc'}/></Pressable>;
 const child=React.cloneElement(children,{
  onPress:(e)=>{if(tapToReveal&&enabled){release(!open);return;}if(open)release(false);else children.props.onPress?.(e);},
  onLongPress:enabled?()=>release(!open):children.props.onLongPress,
  accessibilityActions:actions.map(({name,label})=>({name,label})),
  onAccessibilityAction:e=>{const action=actions.find(a=>a.name===e.nativeEvent.actionName);if(action&&enabled)act(action.run);else children.props.onAccessibilityAction?.(e);},
 });
 return <View onTouchStart={()=>{if(enabled)ownCarousel(true)}} onTouchEnd={()=>ownCarousel(false)} onTouchCancel={()=>ownCarousel(false)} style={{flexDirection:'row',alignItems:'center'}}><View style={[styles.clip,{flex:1}]}>
  <View style={[styles.actions,{width}]} pointerEvents={open&&enabled?'auto':'none'} accessibilityElementsHidden={!open||!enabled} importantForAccessibility={open&&enabled?'auto':'no-hide-descendants'}>{actions.map(button)}</View>
  <Animated.View {...pan.panHandlers} style={{transform:[{translateX:x}]}}><View style={styles.front}>{child}</View></Animated.View>
 </View>{!tapToReveal&&enabled&&<Pressable accessibilityRole="button" accessibilityLabel={open?'Fermer les actions':'Afficher les actions'} onPress={()=>release(!open)} style={{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'}}><Icon name={open?'close':'settings'}/></Pressable>}
 </View>;
}
const styles=StyleSheet.create({clip:{overflow:'hidden',borderRadius:8},actions:{position:'absolute',right:0,top:0,bottom:0,flexDirection:'row',justifyContent:'flex-end'},button:{width:50,alignItems:'center',justifyContent:'center',minHeight:44},front:{backgroundColor:'#191928'}});
