import React,{createContext,forwardRef,useImperativeHandle,useEffect,useRef,useCallback} from 'react';
import {findNodeHandle,Keyboard,ScrollView,TextInput as NativeInput,type ScrollViewProps} from 'react-native';
export const InputFocusContext=createContext<(handle:number)=>void>(()=>{});
/** Android resizes the native window for IME. Scroll the active field into that
 * viewport after focus / IME layout, never add the keyboard height as padding. */
export const KeyboardScroll=forwardRef<ScrollView,ScrollViewProps>(function KeyboardScroll(props,outer){
 const inner=useRef<ScrollView>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null),ownFocus=useRef<number|null>(null);
 useImperativeHandle(outer,()=>inner.current!,[]);
 const reveal=useCallback((fallback?:number)=>{
  if(fallback!==undefined)ownFocus.current=fallback;
  if(timer.current)clearTimeout(timer.current);
  timer.current=setTimeout(()=>{
   if(!Keyboard.isVisible())return;
   const focused=NativeInput.State.currentlyFocusedInput();
   const handle=focused?findNodeHandle(focused):fallback;
   if(handle==null||handle!==ownFocus.current)return;
   inner.current?.scrollResponderScrollNativeHandleToKeyboard(handle,24,true);
  },80);
 },[]);
 useEffect(()=>{const show=Keyboard.addListener('keyboardDidShow',()=>reveal()),change=Keyboard.addListener('keyboardDidChangeFrame',()=>reveal());return ()=>{show.remove();change.remove();if(timer.current)clearTimeout(timer.current);}},[reveal]);
 return <InputFocusContext.Provider value={reveal}><ScrollView {...props} ref={inner} onLayout={e=>{props.onLayout?.(e);if(Keyboard.isVisible())reveal()}} keyboardShouldPersistTaps={props.keyboardShouldPersistTaps??'handled'}>{props.children}</ScrollView></InputFocusContext.Provider>;
});
