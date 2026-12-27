import React,{useEffect,useMemo,useRef,type ReactNode} from 'react';
import {Animated,PanResponder,StyleSheet,type PressableProps} from 'react-native';
import {View,Pressable} from './nativeTheme';
import {Icon} from './PocketIcons';
import {shouldSwipe,swipeOffset,swipeShouldOpen,SWIPE_WIDTH} from './swipeGesture';

type Props={children:React.ReactElement<PressableProps>;open:boolean;setOpen:(open:boolean)=>void;edit?:()=>void;remove?:()=>void;editLabel?:string;removeLabel?:string;disabled?:boolean};
/** A single revealed row is controlled by its list. Actions always require a
 * deliberate press. Vertical scroll and downward refresh remain native. */
export function SwipeRow({children,open,setOpen,edit,remove,editLabel='Modifier',removeLabel='Supprimer',disabled}:Props){
 const x=useRef(new Animated.Value(open?-SWIPE_WIDTH:0)).current;
 const dragging=useRef(false);
 const enabled=!disabled&&!!(edit||remove);
 const release=(next:boolean)=>{dragging.current=false;setOpen(next);Animated.spring(x,{toValue:next?-SWIPE_WIDTH:0,useNativeDriver:true,speed:30,bounciness:0}).start();};
 useEffect(()=>{if(!dragging.current)Animated.timing(x,{toValue:open&&enabled?-SWIPE_WIDTH:0,duration:150,useNativeDriver:true}).start();},[open,enabled,x]);
 const pan=useMemo(()=>PanResponder.create({
  onMoveShouldSetPanResponderCapture:(_,g)=>enabled&&shouldSwipe(g.dx,g.dy)&&(open||g.dx<0),
  onPanResponderGrant:()=>{dragging.current=true;x.stopAnimation();},
  onPanResponderMove:(_,g)=>x.setValue(swipeOffset(open,g.dx)),
  onPanResponderRelease:(_,g)=>release(swipeShouldOpen(open,g.dx,g.vx)),
  onPanResponderTerminate:()=>release(open),
  onPanResponderTerminationRequest:()=>true,
 }),[enabled,open,setOpen,x]);
 const act=(fn:()=>void)=>{release(false);fn();};
 const button=(label:string,icon:'edit'|'close',fn:(()=>void)|undefined)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:!fn||!!disabled}} disabled={!fn||disabled} onPress={()=>fn&&act(fn)} style={[styles.button,{opacity:fn?1:.35,backgroundColor:icon==='close'?'#403222':'#292843'}]}><Icon name={icon} color={icon==='close'?'#f87171':'#a5b4fc'}/></Pressable>;
 const child=React.cloneElement(children,{
  onPress:(e)=>{if(open)release(false);else children.props.onPress?.(e);},
  onLongPress:enabled?()=>release(!open):children.props.onLongPress,
  accessibilityActions:[...(edit?[{name:'edit',label:editLabel}]:[]),...(remove?[{name:'remove',label:removeLabel}]:[])],
  onAccessibilityAction:e=>{if(e.nativeEvent.actionName==='edit'&&edit)act(edit);else if(e.nativeEvent.actionName==='remove'&&remove)act(remove);else children.props.onAccessibilityAction?.(e);},
 });
 return <View style={styles.clip}>
  <View style={styles.actions} pointerEvents={open?'auto':'none'} accessibilityElementsHidden={!open} importantForAccessibility={open?'auto':'no-hide-descendants'}>{button(editLabel,'edit',edit)}{button(removeLabel,'close',remove)}</View>
  <Animated.View {...pan.panHandlers} style={{transform:[{translateX:x}]}}><View style={styles.front}>{child}</View></Animated.View>
 </View>;
}
const styles=StyleSheet.create({clip:{overflow:'hidden',borderRadius:8},actions:{position:'absolute',right:0,top:0,bottom:0,width:SWIPE_WIDTH,flexDirection:'row'},button:{width:50,alignItems:'center',justifyContent:'center',minHeight:44},front:{backgroundColor:'#20202f'}});
