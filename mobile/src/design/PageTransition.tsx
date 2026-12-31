import React,{useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {AccessibilityInfo,Animated,AppState,Easing,View} from 'react-native';
export type PageMotion={epoch:number;direction:-1|0|1};
export const PAGE_TRANSITION_MS=220;
export const PAGE_TRANSITION_DISTANCE=16;
/** Do not animate before the first system preference is known; system
 * accessibility settings override Alfred's local motion preference. */
export function usePageReducedMotion(requested:boolean){
 const [system,setSystem]=useState<boolean|null>(null);
 useEffect(()=>{
  let alive=true,request=0;
  const refresh=()=>{const token=++request;void AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(alive&&token===request)setSystem(v)}).catch(()=>{if(alive&&token===request)setSystem(true)});};
  const subscription=AccessibilityInfo.addEventListener('reduceMotionChanged',v=>{request++;setSystem(v)});
  const resume=AppState.addEventListener('change',state=>{if(state==='active')refresh()});
  refresh();return()=>{alive=false;subscription.remove();resume.remove()};
 },[]);
 return requested||system!==false;
}
/** Animate only the incoming content, never the navigation chrome. Keeping
 * the wrapper mounted preserves the bank consent surface and scroll ref;
 * no old budget screen or duplicate native surface is retained for animation. */
export function PageTransition({motion,reduceMotion,children}:{motion:PageMotion;reduceMotion:boolean;children:ReactNode}){
 const progress=useRef(new Animated.Value(1)).current,lastEpoch=useRef(motion.epoch);
 useLayoutEffect(()=>{
  const changed=lastEpoch.current!==motion.epoch;lastEpoch.current=motion.epoch;
  progress.stopAnimation();
  if(!changed||reduceMotion||motion.direction===0){progress.setValue(1);return;}
  progress.setValue(0);
  const animation=Animated.timing(progress,{toValue:1,duration:PAGE_TRANSITION_MS,easing:Easing.out(Easing.cubic),useNativeDriver:true,isInteraction:false});animation.start();
  return()=>animation.stop();
 },[motion.epoch,motion.direction,reduceMotion,progress]);
 return <View style={{flex:1,overflow:'hidden'}}><Animated.View style={{flex:1,opacity:progress.interpolate({inputRange:[0,1],outputRange:[.55,1]}),transform:[{translateX:progress.interpolate({inputRange:[0,1],outputRange:[motion.direction*PAGE_TRANSITION_DISTANCE,0]})}]}}>{children}</Animated.View></View>;
}
