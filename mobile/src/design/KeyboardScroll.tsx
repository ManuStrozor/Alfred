import React,{createContext,forwardRef,useImperativeHandle,useEffect,useRef,useCallback,useState} from 'react';
import {findNodeHandle,Keyboard,ScrollView,StyleSheet,TextInput as NativeInput,type ScrollViewProps} from 'react-native';
import {imeOverlap,createRevealEpoch,revealScrollOffset} from './keyboardInset';
export const InputFocusContext=createContext<(handle:number)=>void>(()=>{});
type Props=ScrollViewProps&{viewportManaged?:boolean;viewportVisible?:boolean;viewportKey?:number;active?:boolean};
/** A managed sheet moves its entire surface above IME. This scroll only
 * reveals the focused field. Main screens still compensate residual overlap. */
export const KeyboardScroll=forwardRef<ScrollView,Props>(function KeyboardScroll({viewportManaged=false,viewportVisible=false,viewportKey=0,active=true,...props},outer){
 const inner=useRef<ScrollView>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null),ownFocus=useRef<number|null>(null),scrollY=useRef(0);
 const [overlap,setOverlap]=useState(0),revealEpoch=useRef(createRevealEpoch()).current;
 const state=useRef({active,viewportManaged,viewportVisible});state.current={active,viewportManaged,viewportVisible};
 const isVisible=()=>state.current.active&&(state.current.viewportManaged?state.current.viewportVisible:Keyboard.isVisible());
 useImperativeHandle(outer,()=>inner.current!,[]);
 const cancel=useCallback(()=>{revealEpoch.cancel();if(timer.current){clearTimeout(timer.current);timer.current=null;}},[revealEpoch]);
 const reveal=useCallback((fallback?:number)=>{
  if(fallback!==undefined)ownFocus.current=fallback;
  cancel();const epoch=revealEpoch.next();
  timer.current=setTimeout(()=>{
   if(!revealEpoch.current(epoch)||!isVisible())return;
   const focused=NativeInput.State.currentlyFocusedInput();
   const handle=focused?findNodeHandle(focused as unknown as React.Component):fallback;
   if(!focused||handle==null||handle!==ownFocus.current)return;
   const native=inner.current?.getNativeScrollRef(),metrics=Keyboard.metrics();
   const current=()=>revealEpoch.current(epoch)&&isVisible()&&ownFocus.current===handle&&NativeInput.State.currentlyFocusedInput()!=null&&findNodeHandle(NativeInput.State.currentlyFocusedInput() as unknown as React.Component)===handle;
   if(!native)return;
   native.measureInWindow((_x,y,_width,height)=>{
    if(!current())return;
    const remaining=!state.current.viewportManaged&&metrics?imeOverlap(y,height,metrics.screenY):0;
    setOverlap(previous=>previous===remaining?previous:remaining);
    focused.measureInWindow((_ix,inputY,_iw,inputHeight)=>{
     if(!current())return;
     const target=revealScrollOffset(scrollY.current,y,height,inputY,inputHeight,remaining);
     if(Math.abs(target-scrollY.current)>1)inner.current?.scrollTo({y:target,animated:false});
    });
   });
  },55);
 },[cancel,revealEpoch]);
 useEffect(()=>{const show=Keyboard.addListener('keyboardDidShow',()=>reveal()),change=Keyboard.addListener('keyboardDidChangeFrame',()=>reveal()),hide=Keyboard.addListener('keyboardDidHide',()=>{cancel();setOverlap(0)});return ()=>{cancel();show.remove();change.remove();hide.remove();}},[reveal,cancel]);
 useEffect(()=>{if(!active||viewportManaged&&!viewportVisible){cancel();setOverlap(0);if(!active)ownFocus.current=null;}else if(viewportManaged)reveal();},[active,viewportManaged,viewportVisible,viewportKey,cancel,reveal]);
 const flat=StyleSheet.flatten(props.contentContainerStyle)??{},padding=flat.paddingBottom??flat.padding??0;
 return <InputFocusContext.Provider value={reveal}><ScrollView {...props} contentContainerStyle={[props.contentContainerStyle,!viewportManaged&&overlap>0&&{paddingBottom:(typeof padding==='number'?padding:0)+overlap}]} ref={inner} onLayout={e=>{props.onLayout?.(e);if(isVisible())reveal()}} onContentSizeChange={(w,h)=>{props.onContentSizeChange?.(w,h);if(isVisible())reveal()}} onScroll={e=>{scrollY.current=e.nativeEvent.contentOffset.y;props.onScroll?.(e)}} scrollEventThrottle={props.scrollEventThrottle??32} keyboardShouldPersistTaps={props.keyboardShouldPersistTaps??'handled'}>{props.children}</ScrollView></InputFocusContext.Provider>;
});
