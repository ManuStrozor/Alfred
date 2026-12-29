import React from 'react';
import {StyleSheet} from 'react-native';
import Svg,{Path,Line,Circle,Rect,Defs,RadialGradient,Stop} from 'react-native-svg';
import {View,usePresentation} from './nativeTheme';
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

// Static decoration only, never takes touch or accessibility focus. Kept in
// the parent budget card, so header, donut, summaries, carousel stay aligned.
const atmosphere:Record<ComfortLevel,{dark:string;light:string;secondary:string;cx:string;cy:string;opacity:number}>={
 'Tempête':{dark:'#5d349d',light:'#b8a9e3',secondary:'#343d87',cx:'87%',cy:'7%',opacity:.69},
 'Pluie':{dark:'#38558e',light:'#b7ccec',secondary:'#263b66',cx:'84%',cy:'5%',opacity:.72},
 'Nuageux':{dark:'#56617b',light:'#c7cedb',secondary:'#333b50',cx:'65%',cy:'5%',opacity:.55},
 'Éclaircies':{dark:'#177b96',light:'#b3dfe7',secondary:'#236778',cx:'86%',cy:'4%',opacity:.69},
 'Soleil':{dark:'#8a6022',light:'#f0d7a2',secondary:'#785122',cx:'95%',cy:'3%',opacity:.67},
 'Grand soleil':{dark:'#a57422',light:'#f5d485',secondary:'#895d20',cx:'97%',cy:'2%',opacity:.84},
};
export function BudgetAtmosphere({comfort}:{comfort:ComfortLevel|null}){
 const {light,hideAmounts}=usePresentation();
 if(!comfort||hideAmounts)return null;
 const a=atmosphere[comfort],primary=light?a.light:a.dark,secondary=light?a.light:a.secondary;
 return <View style={[StyleSheet.absoluteFillObject,{borderRadius:20,overflow:'hidden'}]} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants">
 <Svg style={StyleSheet.absoluteFillObject} width="100%" height="100%" viewBox="0 0 300 600" preserveAspectRatio="none" pointerEvents="none">
  <Defs>
   <RadialGradient id="weather-glow" cx={a.cx} cy={a.cy} rx="95%" ry="60%"><Stop offset="0" stopColor={primary} stopOpacity={light?.78:a.opacity}/><Stop offset=".46" stopColor={primary} stopOpacity={light?.46:a.opacity*.55}/><Stop offset="1" stopColor={primary} stopOpacity={0}/></RadialGradient>
   <RadialGradient id="weather-haze" cx="4%" cy={comfort==='Nuageux'?'18%':'0%'} rx="82%" ry="50%"><Stop offset="0" stopColor={secondary} stopOpacity={light?.36:.32}/><Stop offset="1" stopColor={secondary} stopOpacity={0}/></RadialGradient>
  </Defs>
  <Rect x={0} y={0} width={300} height={600} fill="url(#weather-glow)"/>
  <Rect x={0} y={0} width={300} height={600} fill="url(#weather-haze)"/>
  {comfort==='Pluie'&&Array.from({length:8},(_,i)=><Line key={i} x1={218+i*13} y1={3+i%3*12} x2={178+i*13} y2={83+i%3*12} stroke={light?'#597ca5':'#acc4eb'} strokeOpacity={light?.12:.10} strokeWidth=".65"/>)}
  {comfort==='Tempête'&&<Path d="M275 0 L247 43 L260 41 L224 86 M247 43 L225 52 L215 70" fill="none" stroke={light?'#7969ab':'#c3b4ff'} strokeOpacity={light?.13:.16} strokeWidth=".9" strokeLinejoin="round"/>}
 </Svg></View>;
}
