import React,{createContext,useContext,useEffect,useLayoutEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {AccessibilityInfo,Animated,AppState,Easing,View} from 'react-native';
export type PageMotion={epoch:number;direction:-1|0|1};
export const PAGE_TRANSITION_MS=350;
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
/** One gate per route entry: the native layout marker and every deferred
 * child body must be ready before starting the animation on the next frame.
 * No fixed loading delay; no state update or render per frame. */
function pageReadiness(){
 let laidOut=false,pending=0,notify=()=>{};
 return {
  ready:()=>laidOut&&pending===0,
  layout(){laidOut=true;notify();},
  hold(){pending++;notify();let held=true;return()=>{if(held){held=false;pending--;notify();}};},
  listen(fn:()=>void){notify=fn;fn();return()=>{if(notify===fn)notify=()=>{};}},
 };
}
const PageReadinessContext=createContext<ReturnType<typeof pageReadiness>|null>(null);
/** Used by content that renders its body only after measuring the viewport.
 * Outside route transitions this does nothing (including in sheets). */
export function usePageContentReady(ready:boolean){
 const gate=useContext(PageReadinessContext);
 useLayoutEffect(()=>!ready&&gate?gate.hold():undefined,[gate,ready]);
}
/** Animate only the incoming content, never the navigation chrome. Keeping
 * the wrapper mounted preserves the bank consent surface and scroll ref;
 * no old budget screen or duplicate native surface is retained for animation. */
export function PageTransition({motion,reduceMotion,children}:{motion:PageMotion;reduceMotion:boolean;children:ReactNode}){
 const progress=useRef(new Animated.Value(1)).current,lastEpoch=useRef(motion.epoch);
 const gate=useMemo(pageReadiness,[motion.epoch]),enabled=!reduceMotion&&motion.direction!==0;
 useLayoutEffect(()=>{
  const changed=lastEpoch.current!==motion.epoch;lastEpoch.current=motion.epoch;
  progress.stopAnimation();
  if(!changed||!enabled){progress.setValue(1);return;}
  progress.setValue(0);
  let active=true,frame:number|undefined,animation:Animated.CompositeAnimation|undefined;
  const unsubscribe=gate.listen(()=>{
   if(!active||frame!==undefined||animation||!gate.ready())return;
   frame=requestAnimationFrame(()=>{
    frame=undefined;
    // A child can request layout again before this frame (e.g. new width).
    if(!active||!gate.ready())return;
    animation=Animated.timing(progress,{toValue:1,duration:PAGE_TRANSITION_MS,easing:Easing.out(Easing.cubic),useNativeDriver:true,isInteraction:false});animation.start();
   });
  });
  return()=>{active=false;unsubscribe();if(frame!==undefined)cancelAnimationFrame(frame);animation?.stop();};
 },[motion.epoch,motion.direction,enabled,gate,progress]);
 return <PageReadinessContext.Provider value={enabled?gate:null}><View style={{flex:1,overflow:'hidden'}}><Animated.View style={{flex:1,opacity:progress.interpolate({inputRange:[0,1],outputRange:[.55,1]}),transform:[{translateX:progress.interpolate({inputRange:[0,1],outputRange:[motion.direction*PAGE_TRANSITION_DISTANCE,0]})}]}}>{children}
  {/* Key only a tiny, noninteractive marker: unlike the persistent viewport,
      it receives an initial native layout even when screen bounds are equal. */}
  {enabled&&<View key={motion.epoch} collapsable={false} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={{position:'absolute',width:1,height:1}} onLayout={()=>gate.layout()}/>}
 </Animated.View></View></PageReadinessContext.Provider>;
}
