import React,{createContext,useContext,useEffect,useLayoutEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {AccessibilityInfo,Animated,AppState,Easing,View} from 'react-native';
export type PageMotion={epoch:number;direction:-1|0|1};
export const PAGE_TRANSITION_MS=500;
export const PAGE_TRANSITION_DISTANCE=16;
// An exceptional missing layout must not strand the destination invisible.
// This deadline only cancels unready motion; it never declares geometry ready.
export const PAGE_PREPARATION_LIMIT_MS=1200;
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
/** True only while a route is being prepared or sliding in. A carousel must
 * establish its geometry immediately during entrance, not start a second
 * height animation underneath the route's translation. */
export function usePageEntering(){return useContext(PageReadinessContext)!==null;}
/** Animate only the incoming content, never the navigation chrome. Keeping
 * the wrapper mounted preserves the bank consent surface and scroll ref.
 * Each route has a fresh native value at its initial offset, so a new tree
 * never paints at the previous route's terminal offset, then jumps backwards.
 * During preparation it is hidden (0 or 1 opacity, never a fractional group
 * alpha). On Android a fractional group alpha on overlapping/elevated cards
 * causes shadows and backgrounds to composite separately. */
export function PageTransition({motion,reduceMotion,children}:{motion:PageMotion;reduceMotion:boolean;children:ReactNode}){
 const enabled=!reduceMotion&&motion.direction!==0,lastEpoch=useRef(motion.epoch);
 const entry=useMemo(()=>{
  const animate=lastEpoch.current!==motion.epoch&&enabled;
  return {animate,started:false,gate:pageReadiness(),progress:new Animated.Value(animate?0:1)};
 },[motion.epoch]);
 const {gate,progress}=entry;
 const [stage,setStage]=useState<{entry:typeof entry;phase:'visible'|'done'}|null>(null);
 const phase=enabled&&entry.animate?(stage?.entry===entry?stage.phase:'waiting'):'done';
 useLayoutEffect(()=>{lastEpoch.current=motion.epoch;},[motion.epoch]);
 useLayoutEffect(()=>{
  if(phase==='done'){
   entry.started=true;progress.stopAnimation();progress.setValue(1);
   // If the keyboard or reduced motion interrupts preparation/motion, do not
   // replay the same route when animations become available again.
   if(stage?.entry!==entry||stage.phase!=='done')setStage({entry,phase:'done'});
   return;
  }
  let active=true,frame:number|undefined,animation:Animated.CompositeAnimation|undefined;
  const unsubscribe=phase==='waiting'?gate.listen(()=>{
   if(!active||entry.started||frame!==undefined||!gate.ready())return;
   frame=requestAnimationFrame(()=>{
    frame=undefined;
    if(!active||entry.started||!gate.ready())return;
    setStage({entry,phase:'visible'});
   });
  }):undefined;
  if(phase==='visible'){
   // The reveal is a separate commit. The first visible frame uses the
   // already-established offset, then one native motion goes to the origin.
   frame=requestAnimationFrame(()=>{
    frame=undefined;
    if(!active||entry.started)return;
    if(!gate.ready()){setStage(null);return;}
    entry.started=true;animation=Animated.timing(progress,{toValue:1,duration:PAGE_TRANSITION_MS,easing:Easing.out(Easing.quad),useNativeDriver:true,isInteraction:false});
    animation.start(()=>{if(active)setStage({entry,phase:'done'});});
   });
  }
  return()=>{active=false;unsubscribe?.();if(frame!==undefined)cancelAnimationFrame(frame);animation?.stop();};
 },[entry,phase]);
 useLayoutEffect(()=>{
  if(!enabled||!entry.animate||entry.started)return;
  // One bounded escape hatch. A lost native layout event (or body which never
  // reports a size) cannot keep the page concealed forever. Skip the slide
  // entirely in that case, rather than animate unverified geometry. Do not
  // reset this timer on phase changes or truncate a slide already started.
  let active=true;
  const timer=setTimeout(()=>{if(active&&!entry.started){entry.started=true;setStage({entry,phase:'done'});}},PAGE_PREPARATION_LIMIT_MS);
  return()=>{active=false;clearTimeout(timer);};
 },[entry,enabled]);
 const waiting=phase==='waiting',entering=phase!=='done';
 return <PageReadinessContext.Provider value={entering?gate:null}><View style={{flex:1,overflow:'hidden'}}><Animated.View pointerEvents={waiting?'none':'auto'} accessibilityElementsHidden={waiting} importantForAccessibility={waiting?'no-hide-descendants':'auto'} style={{flex:1,opacity:waiting?0:1,transform:[{translateX:entering?progress.interpolate({inputRange:[0,1],outputRange:[motion.direction*PAGE_TRANSITION_DISTANCE,0]}):0}]}}>{children}
  {/* Only the marker remounts on navigation. It receives native layout even
      when the persistent viewport has exactly the same bounds. */}
  {entering&&<View key={motion.epoch} collapsable={false} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={{position:'absolute',width:1,height:1}} onLayout={()=>gate.layout()}/>}
 </Animated.View></View></PageReadinessContext.Provider>;
}
