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
const NAV_GAP=10;
const navigationShadeColor=(light:boolean)=>light?'#e2e8f0':'#0d0d1a';
/** The independent system scrim remains semi-opaque when the floating tabs
 * are hidden. The Android window stays edge-to-edge and translucent. */
export function SystemNavigationShade({bottomInset,light}:{bottomInset:number;light:boolean}){
 if(!Number.isFinite(bottomInset)||bottomInset<=0)return null;
 return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{position:'absolute',bottom:0,left:0,right:0,height:bottomInset,zIndex:9,backgroundColor:navigationShadeColor(light),opacity:.58}}/>;
}
/** Full-width fade, independent of the pill's shape. Its opaque stop begins
 * at the system inset, not below the navigation buttons. Only opacity is
 * animated; the gradient does not translate offscreen and expose a gap. */
function FloatingNavigationShade({light,height,bottomInset}:{light:boolean;height:number;bottomInset:number}){
 const shadeHeight=height+NAV_GAP+bottomInset,color=navigationShadeColor(light),systemStart=(height+NAV_GAP)/shadeHeight;
 return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{position:'absolute',left:0,right:0,bottom:0,height:shadeHeight}}>
  <Svg width="100%" height={shadeHeight}><Defs><LinearGradient id="floatingNavigationShade" x1="0%" y1="0%" x2="0%" y2="100%"><Stop offset="0%" stopColor={color} stopOpacity={0}/><Stop offset={systemStart*.65} stopColor={color} stopOpacity={.38}/><Stop offset={systemStart} stopColor={color} stopOpacity={1}/><Stop offset="100%" stopColor={color} stopOpacity={1}/></LinearGradient></Defs><Rect width="100%" height={shadeHeight} fill="url(#floatingNavigationShade)"/></Svg>
 </View>;
}
export function NavigationTabs<T extends string>({tabs,active,hideLabels,light,bottomInset,renderIcon,onPick,onHeight,hidden=false,height=64,reduceMotion=false}:{tabs:readonly {id:T;label:string}[];active:string;hideLabels:boolean;light:boolean;bottomInset:number;renderIcon:(id:T,selected:boolean)=>ReactNode;onPick:(id:T)=>void;onHeight:(height:number)=>void;hidden?:boolean;height?:number;reduceMotion?:boolean}){
 const progress=useRef(new Animated.Value(0)).current,bottom=bottomInset+NAV_GAP;
 useEffect(()=>{
  if(reduceMotion){progress.stopAnimation();progress.setValue(hidden?1:0);return;}
  const animation=Animated.timing(progress,{toValue:hidden?1:0,duration:hidden?190:220,easing:Easing.out(Easing.cubic),useNativeDriver:true,isInteraction:false});animation.start();
  return()=>animation.stop();
 },[hidden,reduceMotion,progress]);
 return <Animated.View pointerEvents={hidden?'none':'box-none'} accessibilityElementsHidden={hidden} importantForAccessibility={hidden?'no-hide-descendants':'auto'} style={{position:'absolute',left:0,right:0,zIndex:10,bottom:0,height:height+bottom,opacity:progress.interpolate({inputRange:[0,1],outputRange:[1,0]})}}>
 <FloatingNavigationShade light={light} height={height} bottomInset={bottomInset}/>
 <Animated.View pointerEvents="box-none" style={{position:'absolute',left:15,right:15,bottom,transform:[{translateY:progress.interpolate({inputRange:[0,1],outputRange:[0,height+bottom+12]})}]}}>
 <View onLayout={e=>onHeight(e.nativeEvent.layout.height)} style={{flexDirection:'row',borderWidth:1,borderColor:'#3e3d50',borderRadius:50,paddingVertical:5,paddingHorizontal:8,elevation:4,backgroundColor:light?"rgba(255,255,255,0.84)":"rgba(36,36,53,0.82)"}}>{tabs.map(x=>{const selected=active===x.id;return <Pressable key={x.id} accessibilityRole="tab" accessibilityLabel={x.label} accessibilityState={{selected}} onPress={()=>onPick(x.id)} style={{flex:1,minWidth:0,alignItems:'center',justifyContent:'center',paddingVertical:5,minHeight:52,borderRadius:10,gap:3}}>{renderIcon(x.id,selected)}{!hideLabels&&<Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} style={{fontSize:11,color:selected?'#a5b4fc':'#b0b0c2',fontWeight:selected?'700':'400'}}>{x.label}</Text>}</Pressable>})}</View>
 </Animated.View>
 </Animated.View>;
}
