import React,{useEffect,useRef} from 'react';
import {Animated,Easing,StyleSheet,View} from 'react-native';
import Svg,{Defs,LinearGradient,Stop,Path,Filter,FeGaussianBlur,FeMerge,FeMergeNode} from 'react-native-svg';
const Mark='M 42 68 C 48 55 51 44 60 35 C 68 43 71 52 73 60 C 69 83 36 67 30 95';
const Shield='M 23 84 C 17 69 10 48 14 27 C 28 23 48 20 60 10 C 73 20 90 23 107 27 C 109 48 105 74 91 94 L 79 71 L 91 94 C 81 108 72 112 60 118 C 50 114 44 109 38 104';
const parts=[{d:Mark,length:125.972758},{d:Shield,length:346.432561}];
const grey='#b0b0c2';
const AnimatedPath=Animated.createAnimatedComponent(Path);
/** Native refresh gesture controls activation. The original drawing replaces
 * the Android stock spinner, and observed pull progress controls the trace. */
export function PullLoader({loading,progress,top}:{loading:boolean;progress:number;top:number}){
 const draw=useRef(new Animated.Value(1)).current;
 useEffect(()=>{
  if(!loading){draw.setValue(1-Math.max(0,Math.min(1,progress)));return;}
  draw.setValue(1);
  const a=Animated.loop(Animated.sequence([
   Animated.timing(draw,{toValue:0,duration:900,easing:Easing.bezier(.42,0,.58,1),useNativeDriver:false}),
   Animated.delay(200),
   Animated.timing(draw,{toValue:-1,duration:900,easing:Easing.bezier(.42,0,.58,1),useNativeDriver:false}),
  ]));
  a.start();return()=>{a.stop();};
 },[loading,progress,draw]);
 if(!loading&&progress<=0)return null;
 const p=loading?1:Math.max(0,Math.min(1,progress));
 return <View style={[StyleSheet.absoluteFill,{zIndex:40}]} pointerEvents={loading?'auto':'none'} accessibilityLabel={loading?'Actualisation en cours':undefined} accessibilityLiveRegion={loading?'polite':'none'} accessibilityState={{busy:loading}}>
  <View style={[StyleSheet.absoluteFill,{backgroundColor:'rgba(0,0,0,0.6)',opacity:p}]}/>
  <View style={{position:'absolute',top:top+10+(loading?56:Math.min(210,75*progress)),alignSelf:'center',width:88,height:88,alignItems:'center',justifyContent:'center',opacity:p,transform:[{scale:.8+.2*p}]}}>
   <Svg width={80} height={80} viewBox="0 0 120 128">
    <Defs><LinearGradient id="alfredPull" x1="0%" y1="0%" x2="100%" y2="100%"><Stop offset="0%" stopColor="#22d3ee"/><Stop offset="55%" stopColor="#818cf8"/><Stop offset="100%" stopColor="#b24bff"/></LinearGradient><Filter id="glow" x="-40%" y="-40%" width="180%" height="180%"><FeGaussianBlur stdDeviation={1.6} result="b"/><FeMerge><FeMergeNode in="b"/><FeMergeNode in="SourceGraphic"/></FeMerge></Filter></Defs>
    {parts.map(({d,length})=><React.Fragment key={d}><Path d={d} fill="none" stroke={loading?"url(#alfredPull)":grey} strokeOpacity={.13} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round"/><AnimatedPath d={d} filter={loading?"url(#glow)":undefined} fill="none" stroke={loading?"url(#alfredPull)":grey} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={[length,length]} strokeDashoffset={draw.interpolate({inputRange:[-1,1],outputRange:[-length,length]})}/></React.Fragment>)}
   </Svg>
  </View>
 </View>;
}
