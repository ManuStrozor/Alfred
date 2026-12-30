import React from 'react';
import {StyleSheet,Image,type ImageSourcePropType} from 'react-native';
import Svg,{Path,Line,Circle} from 'react-native-svg';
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
export function BudgetAtmosphere({comfort}:{comfort:ComfortLevel|null}){
 const {light,hideAmounts}=usePresentation();
 if(!comfort||hideAmounts)return null;
 const a=atmosphere[comfort];
 return <View style={[StyleSheet.absoluteFillObject,{borderRadius:20,overflow:'hidden'}]} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants">
  <Image source={light?a.light:a.dark} resizeMode="contain" fadeDuration={0} style={styles.sky} accessible={false}/>
 </View>;
}
const styles=StyleSheet.create({
 sky:{position:'absolute',top:0,alignSelf:'center',width:'100%',maxWidth:340*480/380,aspectRatio:480/380},
});
