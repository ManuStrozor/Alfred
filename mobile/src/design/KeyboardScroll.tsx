import React,{createContext,forwardRef,useImperativeHandle,useEffect,useRef,useCallback,useState} from 'react';
import {findNodeHandle,Keyboard,ScrollView,StyleSheet,TextInput as NativeInput,type ScrollViewProps} from 'react-native';
import {imeOverlap,createRevealEpoch} from './keyboardInset';
export const InputFocusContext=createContext<(handle:number)=>void>(()=>{});
/** Resize natively, measure remaining overlap only if edge-to-edge did not resize,
 * then reveal the active input for this scroll (main screen or its modal). */
export const KeyboardScroll=forwardRef<ScrollView,ScrollViewProps>(function KeyboardScroll(props,outer){
 const inner=useRef<ScrollView>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null),ownFocus=useRef<number|null>(null);
 const [overlap,setOverlap]=useState(0),revealEpoch=useRef(createRevealEpoch()).current;
 useImperativeHandle(outer,()=>inner.current!,[]);
 const reveal=useCallback((fallback?:number)=>{
  if(fallback!==undefined)ownFocus.current=fallback;
  const epoch=revealEpoch.next();if(timer.current)clearTimeout(timer.current);
  timer.current=setTimeout(()=>{
   if(!revealEpoch.current(epoch)||!Keyboard.isVisible())return;
   const focused=NativeInput.State.currentlyFocusedInput();
   // RN exposes NativeMethods here; findNodeHandle accepts the underlying host instance.
   const handle=focused?findNodeHandle(focused as unknown as React.Component):fallback;
   if(handle==null||handle!==ownFocus.current)return;
   const native=inner.current?.getNativeScrollRef(),metrics=Keyboard.metrics();
   const current=()=>revealEpoch.current(epoch)&&Keyboard.isVisible()&&ownFocus.current===handle;
   const scroll=()=>{if(current())inner.current?.scrollResponderScrollNativeHandleToKeyboard(handle,24,true)};
   if(native&&metrics){native.measureInWindow((_x,y,_width,height)=>{
    if(!current())return;setOverlap(imeOverlap(y,height,metrics.screenY));
    // Allow content to expand before requesting the scroll at the bottom of a form.
    timer.current=setTimeout(scroll,120);
   });}else scroll();
  },80);
 },[revealEpoch]);
 useEffect(()=>{const show=Keyboard.addListener('keyboardDidShow',()=>reveal()),change=Keyboard.addListener('keyboardDidChangeFrame',()=>reveal()),hide=Keyboard.addListener('keyboardDidHide',()=>{revealEpoch.cancel();if(timer.current)clearTimeout(timer.current);setOverlap(0)});return ()=>{revealEpoch.cancel();show.remove();change.remove();hide.remove();if(timer.current)clearTimeout(timer.current);}},[reveal,revealEpoch]);
 const flat=StyleSheet.flatten(props.contentContainerStyle)??{},padding=flat.paddingBottom??flat.padding??0;
 return <InputFocusContext.Provider value={reveal}><ScrollView {...props} contentContainerStyle={[props.contentContainerStyle,overlap>0&&{paddingBottom:(typeof padding==='number'?padding:0)+overlap}]} ref={inner} onLayout={e=>{props.onLayout?.(e);if(Keyboard.isVisible())reveal()}} keyboardShouldPersistTaps={props.keyboardShouldPersistTaps??'handled'}>{props.children}</ScrollView></InputFocusContext.Provider>;
});
