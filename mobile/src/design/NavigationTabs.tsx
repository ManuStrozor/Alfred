import React,{useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {AccessibilityInfo,Animated,Easing,type NativeScrollEvent,type NativeSyntheticEvent} from 'react-native';
import {View,Text,Pressable} from './nativeTheme';
import Svg,{Defs,LinearGradient,Stop,Rect} from 'react-native-svg';
import {createNavigationVisibility,type VerticalScrollSample} from './navigationVisibility';
const scrollSample=(event:NativeSyntheticEvent<NativeScrollEvent>):VerticalScrollSample=>{
 const n=event.nativeEvent;return {y:n.contentOffset.y,viewportHeight:n.layoutMeasurement.height,contentHeight:n.contentSize.height};
};
/** No render per scroll sample; only actual hide/reveal transitions update
 * React. Always visible for screen-reader navigation or while blocked. */
export function useNavigationVisibility(enabled:boolean,blocked:boolean,route:string){
 const [hidden,setHidden]=useState(false),[reader,setReader]=useState(true),controller=useRef(createNavigationVisibility(setHidden)).current;
 useEffect(()=>{let mounted=true,changed=false;
  const sub=AccessibilityInfo.addEventListener('screenReaderChanged',value=>{changed=true;setReader(value);});
  void AccessibilityInfo.isScreenReaderEnabled().then(value=>{if(mounted&&!changed)setReader(value);}).catch(()=>{});
  return()=>{mounted=false;sub.remove();};
 },[]);
 const allowed=enabled&&!blocked&&!reader;
 useLayoutEffect(()=>{controller.setEnabled(allowed);controller.reset();},[allowed,route,controller]);
 const reveal=controller.reset;
 return {hidden:allowed&&hidden,reveal,handlers:allowed?{
  scrollEventThrottle:16,
  onScrollBeginDrag:(e:NativeSyntheticEvent<NativeScrollEvent>)=>controller.begin(scrollSample(e)),
  onScroll:(e:NativeSyntheticEvent<NativeScrollEvent>)=>controller.scroll(scrollSample(e)),
  onScrollEndDrag:(e:NativeSyntheticEvent<NativeScrollEvent>)=>controller.end(scrollSample(e),Date.now()),
  onMomentumScrollBegin:(e:NativeSyntheticEvent<NativeScrollEvent>)=>controller.momentumBegin(scrollSample(e),Date.now()),
  onMomentumScrollEnd:(e:NativeSyntheticEvent<NativeScrollEvent>)=>controller.momentumEnd(scrollSample(e)),
 }:{}};
}
// A real gradient, not a blocking view or a solid system-bar background.
// The window is already edge-to-edge; paint behind Android's actual bottom
// inset without overriding the system's gesture/three-button surface.
export function SystemNavigationShade({bottomInset,light}:{bottomInset:number;light:boolean}){
 if(!Number.isFinite(bottomInset)||bottomInset<=0)return null;
 const height=bottomInset+18,color=light?'#334155':'#000000',strength=light?.16:.43;
 return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{position:'absolute',bottom:0,left:0,right:0,height,zIndex:9}}>
  <Svg width="100%" height={height}><Defs><LinearGradient id="systemNavigationShade" x1="0%" y1="0%" x2="0%" y2="100%"><Stop offset="0%" stopColor={color} stopOpacity={0}/><Stop offset={18/height} stopColor={color} stopOpacity={strength*.55}/><Stop offset="100%" stopColor={color} stopOpacity={strength}/></LinearGradient></Defs><Rect width="100%" height={height} fill="url(#systemNavigationShade)"/></Svg>
 </View>;
}
function FloatingNavigationShade({light}:{light:boolean}){
 const color=light?'#334155':'#000000',strength=light?.19:.45;
 return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{position:'absolute',left:8,right:8,bottom:-14,height:28}}>
  <Svg width="100%" height={28}><Defs><LinearGradient id="floatingNavigationShade" x1="0%" y1="0%" x2="0%" y2="100%"><Stop offset="0%" stopColor={color} stopOpacity={strength*.42}/><Stop offset="35%" stopColor={color} stopOpacity={strength}/><Stop offset="70%" stopColor={color} stopOpacity={strength*.24}/><Stop offset="100%" stopColor={color} stopOpacity={0}/></LinearGradient></Defs><Rect width="100%" height={28} rx={14} fill="url(#floatingNavigationShade)"/></Svg>
 </View>;
}
export function NavigationTabs<T extends string>({tabs,active,hideLabels,light,bottom,renderIcon,onPick,onHeight,hidden=false,height=64,reduceMotion=false}:{tabs:readonly {id:T;label:string}[];active:string;hideLabels:boolean;light:boolean;bottom:number;renderIcon:(id:T,selected:boolean)=>ReactNode;onPick:(id:T)=>void;onHeight:(height:number)=>void;hidden?:boolean;height?:number;reduceMotion?:boolean}){
 const progress=useRef(new Animated.Value(0)).current;
 useEffect(()=>{
  if(reduceMotion){progress.stopAnimation();progress.setValue(hidden?1:0);return;}
  const animation=Animated.timing(progress,{toValue:hidden?1:0,duration:hidden?190:220,easing:Easing.out(Easing.cubic),useNativeDriver:true,isInteraction:false});animation.start();
  return()=>animation.stop();
 },[hidden,reduceMotion,progress]);
 return <Animated.View pointerEvents={hidden?'none':'auto'} accessibilityElementsHidden={hidden} importantForAccessibility={hidden?'no-hide-descendants':'auto'} style={{position:'absolute',left:15,right:15,zIndex:10,bottom,opacity:progress.interpolate({inputRange:[0,1],outputRange:[1,0]}),transform:[{translateY:progress.interpolate({inputRange:[0,1],outputRange:[0,height+bottom+12]})}]}}>
 <FloatingNavigationShade light={light}/>
 <View onLayout={e=>onHeight(e.nativeEvent.layout.height)} style={{flexDirection:'row',borderWidth:1,borderColor:'#3e3d50',borderRadius:50,paddingVertical:5,paddingHorizontal:8,elevation:4,backgroundColor:light?"rgba(255,255,255,0.84)":"rgba(36,36,53,0.82)"}}>{tabs.map(x=>{const selected=active===x.id;return <Pressable key={x.id} accessibilityRole="tab" accessibilityLabel={x.label} accessibilityState={{selected}} onPress={()=>onPick(x.id)} style={{flex:1,minWidth:0,alignItems:'center',justifyContent:'center',paddingVertical:5,minHeight:52,borderRadius:10,gap:3}}>{renderIcon(x.id,selected)}{!hideLabels&&<Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} style={{fontSize:11,color:selected?'#a5b4fc':'#b0b0c2',fontWeight:selected?'700':'400'}}>{x.label}</Text>}</Pressable>})}</View>
 </Animated.View>;
}
