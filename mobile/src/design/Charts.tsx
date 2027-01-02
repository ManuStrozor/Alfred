import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {AccessibilityInfo,Animated,Easing,StyleSheet} from 'react-native';
import Svg,{Circle,Line,Path} from 'react-native-svg';
import {View,Text,Pressable,usePresentation} from './nativeTheme';
import {ringSegments,ringHit} from './chartRing';
import {RING_TRANSITION_MS,ringFrame,shouldAnimateRing,staticRing,type RingFrame} from './ringTransition';
import {progressRatio} from './pocketAppearance';
import {formatEUR} from '../domain/money';
const s=StyleSheet.create({ringLabel:{fontSize:15,color:'#b0b0c2',fontWeight:'600',textAlign:'center'},heroAmount:{color:'#ebebf4',fontSize:40,fontWeight:'800',fontVariant:['tabular-nums']},muted:{color:'#b0b0c2',fontSize:12},progressTrack:{height:5,borderRadius:3,backgroundColor:'#3e3d50',overflow:'hidden',marginTop:8},progressFill:{height:5,borderRadius:3}});
/** System motion preference also applies when Alfred's own toggle is off.
 * Wait for the first native preference before enabling any animation. */
function useReduceRingMotion(requested?:boolean){
 const presentation=usePresentation(),[system,setSystem]=useState<boolean|null>(null);
 useEffect(()=>{
  let alive=true,changed=false;
  const subscription=AccessibilityInfo.addEventListener('reduceMotionChanged',v=>{changed=true;setSystem(v)});
  void AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(alive&&!changed)setSystem(v)}).catch(()=>{if(alive&&!changed)setSystem(true)});
  return ()=>{alive=false;subscription.remove()};
 },[]);
 return !!requested||!!presentation.reduceMotion||system!==false;
}
export function ChartRing({slices,total,label,amount,caption,background,onSlice,onBack,onCenter,transitionKey,reduceMotion}:{slices:{id:string;amount:number;color:string}[];total:number;label:string;amount:number;caption:string;background:string;onSlice:(id:string)=>void;onBack?:()=>void;onCenter?:()=>void;transitionKey?:string;reduceMotion?:boolean}){
 const segments=useMemo(()=>ringSegments(slices,total,87,9,5),[slices,total]),[size,setSize]=useState(0),reduced=useReduceRingMotion(reduceMotion);
 const target=useMemo(()=>staticRing(segments,{label,amount,caption,back:!!onBack}),[segments,label,amount,caption,!!onBack]),signature=useMemo(()=>JSON.stringify([segments.map(x=>[x.id,x.span,x.color]),label,amount,caption,!!onBack,background]),[segments,label,amount,caption,!!onBack,background]);
 const desired=useRef(target);desired.current=target;
 const [frame,setFrame]=useState<RingFrame>(target),displayed=useRef(frame),previousKey=useRef(transitionKey);
 const gate=useRef(false);
 useLayoutEffect(()=>{
  const before=previousKey.current;previousKey.current=transitionKey;
  const next=desired.current,from=displayed.current;
  const paint=(x:RingFrame)=>{displayed.current=x;gate.current=x.running;setFrame(x)};
  if(!shouldAnimateRing(before,transitionKey,reduced)){paint(next);return;}
  // Keep the entire animation local to this chart; the account carousel and
  // budget engine never receive frame updates. Rapid reversals start from the
  // last painted geometry rather than jumping back to an old endpoint.
  let cancelled=false,id=0,started:number|undefined;
  paint({...from,running:true});
  const tick=(time:number)=>{
   if(cancelled)return;started??=time;
   const progress=Math.min(1,(time-started)/RING_TRANSITION_MS);
   paint(ringFrame(from,next,progress));
   if(progress<1)id=requestAnimationFrame(tick);
  };
  id=requestAnimationFrame(tick);
  return ()=>{cancelled=true;cancelAnimationFrame(id)};
 },[transitionKey,signature,reduced]);
 const c=frame.centre;
 return <View style={{alignItems:'center',gap:12}}><View onLayout={e=>setSize(e.nativeEvent.layout.width)} style={{width:'100%',maxWidth:300,aspectRatio:1,alignItems:'center',justifyContent:'center'}}>
 <Svg width="100%" height="100%" viewBox="0 0 200 200" pointerEvents="none">
 {frame.trackOpacity>0&&<Circle cx={100} cy={100} r={87} stroke={background} strokeWidth={9} opacity={frame.trackOpacity} fill="none"/>}
 {frame.arcs.map((x,i)=><Circle key={i} cx={100} cy={100} r={87} stroke={x.color} strokeWidth={x.width} strokeLinecap="round" fill="none" strokeDasharray={x.full?undefined:[x.length,x.circumference-x.length]} strokeDashoffset={x.full?undefined:x.offset} transform="rotate(-90 100 100)"/>)}
 </Svg><Pressable accessible={false} style={{position:'absolute',top:0,bottom:0,left:0,right:0}} onPress={e=>{const hit=ringHit(segments,e.nativeEvent.locationX,e.nativeEvent.locationY,size);if(hit==='centre'){if(onBack)onBack();else if(!gate.current)onCenter?.();}else if(hit&&!gate.current)onSlice(hit);}}/>
 <View pointerEvents="none" accessibilityElementsHidden={frame.running} importantForAccessibility={frame.running?'no-hide-descendants':'auto'} style={{position:'absolute',left:'16%',right:'16%',top:0,bottom:0,alignItems:'center',justifyContent:'center',gap:6,opacity:frame.opacity}}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.55} style={s.ringLabel}>{c.label}</Text><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.42} style={[s.heroAmount,{fontSize:42,textAlign:'center'},c.amount<0&&{color:'#f87171'}]}>{formatEUR(c.amount)}</Text><Text style={[s.muted,{textAlign:'center'}]}>{c.caption}</Text>{c.back&&<Text style={s.muted}>← Retour</Text>}</View>
 {(!!onBack||!!onCenter&&!frame.running)&&<Pressable accessibilityRole="button" accessibilityLabel={onBack?'Revenir au niveau précédent':'Détail du reste disponible · '+formatEUR(amount)} style={{position:'absolute',top:'34%',bottom:'34%',left:'34%',right:'34%'}} onPress={onBack??onCenter}/>}
 </View></View>;
}
/** Fade the real legend groups, with no interpolated amounts or live touch
 * targets for an old level. Native opacity keeps list rows off the JS frame loop. */
export function RingLegendTransition({transitionKey,reduceMotion,children}:{transitionKey:string;reduceMotion?:boolean;children:React.ReactNode}){
 const reduced=useReduceRingMotion(reduceMotion),opacity=useRef(new Animated.Value(1)).current;
 const previous=useRef(transitionKey),visible=useRef({key:transitionKey,children}),latest=useRef(children);latest.current=children;
 const [displayKey,setDisplayKey]=useState(transitionKey),[running,setRunning]=useState(false),epoch=useRef(0);
 if(displayKey===transitionKey)visible.current={key:transitionKey,children};
 useLayoutEffect(()=>{
  const prior=previous.current;previous.current=transitionKey;
  const token=++epoch.current;
  opacity.stopAnimation();
  const valid=()=>epoch.current===token;
  const cleanup=()=>{epoch.current++;opacity.stopAnimation()};
  const settle=()=>{if(!valid())return;visible.current={key:transitionKey,children:latest.current};setDisplayKey(transitionKey);setRunning(false);opacity.setValue(1)};
  if(!shouldAnimateRing(prior,transitionKey,reduced)){settle();return cleanup;}
  const half=RING_TRANSITION_MS/2;
  setRunning(true);
  const fadeIn=()=>{
   if(!valid())return;
   visible.current={key:transitionKey,children:latest.current};setDisplayKey(transitionKey);
   Animated.timing(opacity,{toValue:1,duration:half,easing:Easing.inOut(Easing.quad),useNativeDriver:true}).start(({finished})=>{if(finished&&valid())setRunning(false)});
  };
  if(visible.current.key===transitionKey)fadeIn();
  else Animated.timing(opacity,{toValue:0,duration:half,easing:Easing.inOut(Easing.quad),useNativeDriver:true}).start(({finished})=>{if(finished)fadeIn()});
  return cleanup;
 },[transitionKey,reduced,opacity]);
 const disabled=running||displayKey!==transitionKey;
 return <Animated.View style={{opacity}} pointerEvents={disabled?'none':'auto'} accessibilityElementsHidden={disabled} importantForAccessibility={disabled?'no-hide-descendants':'auto'}>{displayKey===transitionKey?children:visible.current.children}</Animated.View>;
}
export function ForecastChart({values,light}:{values:number[];light:boolean}){
 if(!values.length)return null;
 const low=Math.min(0,...values),high=Math.max(0,...values),span=high-low||1;
 const y=(v:number)=>110-100*(v-low)/span, px=(i:number)=>values.length===1?150:10+280*i/(values.length-1);
 const d=values.map((v,i)=>(i?'L':'M')+px(i)+' '+y(v)).join(' ');
 return <Svg width="100%" height={120} viewBox="0 0 300 120" accessibilityLabel="Disponible estimé par cycle, sans report"><Line x1={10} x2={290} y1={y(0)} y2={y(0)} stroke={light?'#94a3b8':'#64647d'} strokeDasharray="4 4"/><Path d={d} stroke={light?'#4338ca':'#818cf8'} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round"/>{values.map((v,i)=><Circle key={i} cx={px(i)} cy={y(v)} r={3} fill={v<0?'#f87171':'#818cf8'}/>)}</Svg>;
}
export function Progress({amount,total,color='#818cf8'}:{amount:number;total:number;color?:string}){
 return <View style={s.progressTrack}><View style={[s.progressFill,{backgroundColor:amount>total?'#f87171':color,width:`${progressRatio(amount,total)*100}%`}]}/></View>;
}
