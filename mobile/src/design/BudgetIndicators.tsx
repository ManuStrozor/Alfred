import React from 'react';
import {Animated,type ImageSourcePropType} from 'react-native';
import Svg,{Path,Line,Circle} from 'react-native-svg';
import {View,usePresentation} from './nativeTheme';
import {ATMOSPHERE_FRAME,SKY_RATIO,skyFrame,atmosphereRange} from './atmosphereGeometry';
import {dialGeometry,type RhythmLevel,type ComfortLevel} from '../domain/budgetIndicators';

export function RhythmGauge({level,size=34}:{level:RhythmLevel|null;size?:number}){
 const {light,hideAmounts}=usePresentation(),shown=hideAmounts?null:level;
 const color=shown?(light?shown.lightColor:shown.color):light?'#64748b':'#9b9fb5';
 const g=dialGeometry(shown?.speed??0),track=light?'#c5cbd6':'#42475c';
 return <Svg width={size} height={size*.82} viewBox="0 0 144 114" accessible={false} pointerEvents="none">
 <Path d={g.track} stroke={track} fill="none" strokeWidth={8.5} strokeLinecap="round"/>
 {shown&&<Path d={g.active} stroke={color} fill="none" strokeWidth={8.5} strokeLinecap="round"/>}
 {g.ticks.map(([a,b],i)=><Line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={light?'#64748b':'#74778a'} strokeWidth={2.4} strokeLinecap="round"/>)}
 {shown?.warning?<><Line x1={72} y1={43} x2={72} y2={69} stroke={color} strokeLinecap="round" strokeWidth={6.6}/><Circle cx={72} cy={84} r={3.7} fill={color}/></>:shown?<><Line x1={72} y1={72} x2={g.needle[0]} y2={g.needle[1]} stroke={color} strokeWidth={5.6} strokeLinecap="round"/><Circle cx={72} cy={72} r={6.6} fill={color}/></>:<Path d="M56 72H88" stroke={color} strokeWidth={5.6} strokeLinecap="round"/>}
 </Svg>;
}

// Original illustrated skies are bundled locally, with a theme-specific
// fade baked into the bottom edge. Static decoration never takes touch or
// accessibility focus; the budget card keeps its existing content/geometry.
const atmosphere:Record<ComfortLevel,{dark:ImageSourcePropType;light:ImageSourcePropType}>={
 'Tempête':{dark:require('../../assets/weather/storm-dark.jpg'),light:require('../../assets/weather/storm-light.jpg')},
 'Pluie':{dark:require('../../assets/weather/rain-dark.jpg'),light:require('../../assets/weather/rain-light.jpg')},
 'Nuageux':{dark:require('../../assets/weather/cloudy-dark.jpg'),light:require('../../assets/weather/cloudy-light.jpg')},
 'Éclaircies':{dark:require('../../assets/weather/breaks-dark.jpg'),light:require('../../assets/weather/breaks-light.jpg')},
 'Soleil':{dark:require('../../assets/weather/sun-dark.jpg'),light:require('../../assets/weather/sun-light.jpg')},
 'Grand soleil':{dark:require('../../assets/weather/bright-sun-dark.jpg'),light:require('../../assets/weather/bright-sun-light.jpg')},
};
export function BudgetAtmosphere({levels,offset,pageWidth,cardWidth,activeIndex}:{levels:readonly (ComfortLevel|null)[];offset:Animated.Value;pageWidth:number;cardWidth:number;activeIndex:number}){
 const {light,hideAmounts,reduceMotion}=usePresentation();
 if(hideAmounts||!levels.some(Boolean))return null;
 const frame=cardWidth>0?skyFrame(cardWidth):{position:'absolute' as const,top:0,left:0,width:'100%' as const,aspectRatio:SKY_RATIO};
 const fixed=reduceMotion||pageWidth<=0||levels.length<2;
 const selected=Math.max(0,Math.min(levels.length-1,activeIndex));
 return <View style={[ATMOSPHERE_FRAME,{borderRadius:20,overflow:'hidden'}]} collapsable={false} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants">
  {levels.map((comfort,i)=>{
   if(fixed&&i!==selected)return null;
   const a=comfort?atmosphere[comfort]:null,range=atmosphereRange(i,pageWidth);
   const opacity=!fixed&&range?offset.interpolate({...range,extrapolate:'clamp'}):1;
   // The JPEG itself is opaque and already fades to the card color. Animate
   // just one native drawable (not a View background plus a child image):
   // Android's non-offscreen alpha compositing must not double-dim the sky.
   return a?<Animated.Image key={i} source={light?a.light:a.dark} resizeMode="contain" fadeDuration={0} style={[frame,{opacity}]} accessible={false}/>:
    <Animated.View key={i} style={[ATMOSPHERE_FRAME,{backgroundColor:light?'#eef0f4':'#191928',opacity}]} pointerEvents="none" collapsable={false}/>;
  })}
 </View>;
}
