import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Animated,Easing,StyleSheet,View} from 'react-native';
import Svg,{Path} from 'react-native-svg';
import {usePresentation} from './nativeTheme';
import {alfredLogoPaths} from './PullLoader';

// A fast local read is usually completed before this threshold. Never keep
// the interface waiting after the read has finished merely for animation.
export const LOCAL_LOADER_DELAY_MS=200;

/** Local open/refresh/mutation indicator. Unlike the explicitly requested
 * bank pull, it has no native gesture, modal, sheet or layout side effects.
 * Existing choice sheets take precedence in AlfredMessageHost. */
export function CentralRefreshLoader({loading,reduceMotion}:{loading:boolean;reduceMotion:boolean}){
 const {light}=usePresentation(),[visible,setVisible]=useState(false),opacity=useRef(new Animated.Value(1)).current;
 useLayoutEffect(()=>{
  if(!loading){setVisible(false);return;}
  let active=true;
  const timer=setTimeout(()=>{if(active)setVisible(true)},LOCAL_LOADER_DELAY_MS);
  return ()=>{active=false;clearTimeout(timer);};
 },[loading]);
 useEffect(()=>{
  opacity.setValue(1);
  if(!loading||!visible||reduceMotion)return;
  const fade=(toValue:number)=>Animated.timing(opacity,{toValue,duration:540,easing:Easing.inOut(Easing.quad),useNativeDriver:true,isInteraction:false});
  const pulse=Animated.loop(Animated.sequence([fade(.45),fade(1)]));
  pulse.start();return()=>{pulse.stop();opacity.setValue(1);};
 },[loading,visible,reduceMotion,opacity]);
 if(!loading||!visible)return null;
 const color=light?'#4338ca':'#a5b4fc';
 return <View style={[StyleSheet.absoluteFill,{alignItems:'center',justifyContent:'center',zIndex:41}]} pointerEvents="auto" accessible accessibilityRole="progressbar" accessibilityLabel="Actualisation en cours" accessibilityLiveRegion="polite" accessibilityState={{busy:true}}>
  <View style={{width:84,height:84,borderRadius:24,backgroundColor:light?'#ffffff':'#242435',borderWidth:1,borderColor:light?'#cbd5e1':'#3e3d50',alignItems:'center',justifyContent:'center',elevation:5,shadowColor:'#000000',shadowOpacity:.2,shadowRadius:8,shadowOffset:{width:0,height:3}}}>
   <Animated.View style={{opacity}} accessible={false} importantForAccessibility="no-hide-descendants"><Svg width={58} height={58} viewBox="0 0 120 128">{alfredLogoPaths.map(d=><Path key={d} d={d} fill="none" stroke={color} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round"/>)}</Svg></Animated.View>
  </View>
 </View>;
}
