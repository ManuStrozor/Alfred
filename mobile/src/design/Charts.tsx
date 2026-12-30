import React,{useState} from 'react';
import {StyleSheet} from 'react-native';
import Svg,{Circle,Line,Path} from 'react-native-svg';
import {View,Text,Pressable} from './nativeTheme';
import {ringSegments,ringHit} from './chartRing';
import {progressRatio} from './pocketAppearance';
import {formatEUR} from '../domain/money';
const s=StyleSheet.create({ringLabel:{fontSize:15,color:'#b0b0c2',fontWeight:'600',textAlign:'center'},heroAmount:{color:'#ebebf4',fontSize:40,fontWeight:'800',fontVariant:['tabular-nums']},muted:{color:'#b0b0c2',fontSize:12},progressTrack:{height:5,borderRadius:3,backgroundColor:'#3e3d50',overflow:'hidden',marginTop:8},progressFill:{height:5,borderRadius:3}});
export function ChartRing({slices,total,label,amount,caption,background,onSlice,onBack}:{slices:{id:string;amount:number;color:string}[];total:number;label:string;amount:number;caption:string;background:string;onSlice:(id:string)=>void;onBack?:()=>void}){
 const segments=ringSegments(slices,total,87,9,5),[size,setSize]=useState(0);
 return <View style={{alignItems:'center',gap:12}}><View onLayout={e=>setSize(e.nativeEvent.layout.width)} style={{width:'100%',maxWidth:300,aspectRatio:1,alignItems:'center',justifyContent:'center'}}>
 <Svg width="100%" height="100%" viewBox="0 0 200 200" pointerEvents="none">
 {!segments.length&&<Circle cx={100} cy={100} r={87} stroke={background} strokeWidth={9} fill="none"/>}
 {segments.map(x=><Circle key={x.id} cx={100} cy={100} r={87} stroke={x.color} strokeWidth={x.width} strokeLinecap="round" fill="none" strokeDasharray={x.full?undefined:[x.length,x.circumference-x.length]} strokeDashoffset={x.full?undefined:x.offset} transform="rotate(-90 100 100)"/>)}
 </Svg><Pressable accessible={false} style={{position:'absolute',top:0,bottom:0,left:0,right:0}} onPress={e=>{const hit=ringHit(segments,e.nativeEvent.locationX,e.nativeEvent.locationY,size);if(hit==='centre')onBack?.();else if(hit)onSlice(hit);}}/>
 <View pointerEvents="none" style={{position:'absolute',left:'16%',right:'16%',top:0,bottom:0,alignItems:'center',justifyContent:'center',gap:6}}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.55} style={s.ringLabel}>{label}</Text><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.42} style={[s.heroAmount,{fontSize:42,textAlign:'center'},amount<0&&{color:'#f87171'}]}>{formatEUR(amount)}</Text><Text style={[s.muted,{textAlign:'center'}]}>{caption}</Text>{!!onBack&&<Text style={s.muted}>← Retour</Text>}</View>
 {!!onBack&&<Pressable accessibilityRole="button" accessibilityLabel="Revenir au niveau précédent" style={{position:'absolute',top:'34%',bottom:'34%',left:'34%',right:'34%'}} onPress={onBack}/>}
 </View></View>;
}
export function ForecastChart({values,light}:{values:number[];light:boolean}){
 if(!values.length)return null;
 const low=Math.min(0,...values),high=Math.max(0,...values),span=high-low||1;
 const y=(v:number)=>110-100*(v-low)/span, px=(i:number)=>values.length===1?150:10+280*i/(values.length-1);
 const d=values.map((v,i)=>(i?'L':'M')+px(i)+' '+y(v)).join(' ');
 return <Svg width="100%" height={120} viewBox="0 0 300 120" accessibilityLabel="Évolution du disponible prévisionnel"><Line x1={10} x2={290} y1={y(0)} y2={y(0)} stroke={light?'#94a3b8':'#64647d'} strokeDasharray="4 4"/><Path d={d} stroke={light?'#4338ca':'#818cf8'} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round"/>{values.map((v,i)=><Circle key={i} cx={px(i)} cy={y(v)} r={3} fill={v<0?'#f87171':'#818cf8'}/>)}</Svg>;
}
export function Progress({amount,total,color}:{amount:number;total:number;color:string}){
 return <View style={s.progressTrack}><View style={[s.progressFill,{backgroundColor:amount>total?'#f87171':color,width:`${progressRatio(amount,total)*100}%`}]}/></View>;
}
