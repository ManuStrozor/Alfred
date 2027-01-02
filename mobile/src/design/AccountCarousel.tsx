import React,{useEffect,useLayoutEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {Animated,Easing,ScrollView,useWindowDimensions,type NativeSyntheticEvent,type NativeScrollEvent} from 'react-native';
import {View,Text,Pressable,usePresentation} from './nativeTheme';
import {pageIndex,carouselIndex,carouselHeight,alignedPage,PAGINATION_DOT,PAGINATION_STEP,paginationWidth,paginationRange,carouselPages} from './carouselGeometry';
import {frameAt,framePosition,type CarouselSync} from './carouselSync';
import {usePageContentReady,usePageEntering} from './PageTransition';
type Scope={id:string;name:string};
export function AccountCarousel({scopes,initialId,onPick,renderPage,motionOffset,onViewport,onActive,sync,pageNoun='Compte'}:{scopes:Scope[];initialId?:string|null;onPick?:(id:string)=>void;renderPage:(id:string)=>ReactNode;motionOffset?:Animated.Value;onViewport?:(width:number)=>void;onActive?:(id:string|undefined)=>void;sync?:CarouselSync;pageNoun?:'Compte'|'Cycle'}){
 const {reduceMotion}=usePresentation(),entering=usePageEntering(),{fontScale}=useWindowDimensions(),headerHeight=Math.max(44,Math.ceil(46*fontScale)),ids=scopes.map(s=>s.id),identity=JSON.stringify(ids);
 const [width,setWidth]=useState(0),[chosen,setChosen]=useState(()=>scopes[carouselIndex(ids,initialId)]?.id),[heights,setHeights]=useState<Record<string,number>>({});
 const [mounted,setMounted]=useState(()=>carouselPages(ids,new Set<string>(),carouselIndex(ids,initialId))),mountedRef=useRef(mounted);
 const lastHeight=useRef<{value:number;animated:boolean}|undefined>(undefined);
 const owner=useRef({}).current;
 const localOffset=useRef(new Animated.Value(0)).current,scrollX=motionOffset??localOffset;
 const scroll=useRef<ScrollView>(null),offsetKey=useRef(''),latest=useRef(chosen),height=useRef(new Animated.Value(0)).current;
 const busy=useRef(false),dragging=useRef(false),target=useRef<number|null>(null),position=useRef(0),timer=useRef<ReturnType<typeof setTimeout>|null>(null),sized=useRef(false);
 const page=carouselIndex(ids,chosen??initialId),actual=scopes[page]?.id,maxHeight=carouselHeight(ids,heights,actual,true),activeHeight=carouselHeight(ids,heights,actual,false);
 const geometryKey=width+':'+identity;
 const layoutWidth=useRef(0),contentWidth=useRef(0),[positioned,setPositioned]=useState('');
 const positionKey=(key:string,id:string|undefined)=>JSON.stringify([key,id]);
 // The prop is set only when the width-keyed native scroller mounts. Android
 // applies that starting offset during native layout (and does not first show
 // page zero). Subsequent user gestures remain uncontrolled.
 const initialOffset=useMemo(()=>({x:page*width,y:0}),[width]);
 // Wait for selected geometry AND native viewport/content layout + alignment,
 // not another slide's fallback height nor a JS scrollX estimate.
 const requested=initialId&&ids.includes(initialId)?initialId:actual;
 usePageContentReady(!scopes.length||(width>0&&actual!==undefined&&actual===requested&&(heights[actual]??0)>0&&positioned===positionKey(geometryKey,actual)));
 const dotRange=paginationRange(width,ids.length),dotPosition=!reduceMotion&&dotRange?scrollX.interpolate({...dotRange,extrapolate:'clamp'}):page*PAGINATION_STEP;
 useEffect(()=>{onActive?.(actual);},[actual,onActive]);
 const options=useRef({ids,width,heights,reduceMotion,entering,onPick,maxHeight,geometryKey});options.current={ids,width,heights,reduceMotion,entering,onPick,maxHeight,geometryKey};
 const preload=(index:number)=>{const next=carouselPages(options.current.ids,mountedRef.current,index);if(next!==mountedRef.current){mountedRef.current=next;setMounted(next);}};
 const clearTimer=()=>{if(timer.current){clearTimeout(timer.current);timer.current=null;}};
 const adjust=(h:number|undefined,animated:boolean)=>{
  if(!h)return;
  const animate=animated&&!options.current.reduceMotion&&!options.current.entering&&sized.current,last=lastHeight.current;
  if(last?.value===h&&(animate||!last.animated))return;
  lastHeight.current={value:h,animated:animate};height.stopAnimation();
  if(!animate){height.setValue(h);sized.current=true;}
  else Animated.timing(height,{toValue:h,duration:190,easing:Easing.out(Easing.cubic),useNativeDriver:false,isInteraction:false}).start();
 };
 useLayoutEffect(()=>{adjust(busy.current?maxHeight:activeHeight,!busy.current);},[maxHeight,activeHeight,reduceMotion,entering]);
 useEffect(()=>()=>{clearTimer();height.stopAnimation();},[height]);
 const begin=()=>{clearTimer();busy.current=true;adjust(options.current.maxHeight,false);};
 const settle=(x:number)=>{
  const o=options.current,index=pageIndex(x,o.width,o.ids.length),id=o.ids[index];
  clearTimer();if(!id||dragging.current)return;preload(index);
  if(alignedPage(x,o.width,o.ids.length)===null||Math.abs(position.current-index*o.width)>1)scroll.current?.scrollTo({x:index*o.width,animated:false});
  busy.current=false;target.current=null;position.current=index*o.width;scrollX.setValue(position.current);
  if(latest.current!==id){latest.current=id;setChosen(id);o.onPick?.(id);}
  if(offsetKey.current===o.geometryKey)setPositioned(positionKey(o.geometryKey,id));
  sync?.emit(owner,frameAt(o.ids,index,true));
  adjust(carouselHeight(o.ids,o.heights,id,false),true);
 };
 // Android programmatic scrolls and slow drags do not always emit a momentum
 // end. Debounce only after release; actual scroll events postpone the fallback.
 const awaitStop=()=>{clearTimer();timer.current=setTimeout(()=>{if(!dragging.current&&busy.current){const o=options.current;const x=target.current===null?position.current:target.current*o.width;settle(x);}},180);};
 const moveTo=(index:number,animated:boolean,notify:boolean)=>{
  if(notify)sync?.claim(owner);
  if(!scopes.length)return;
  const i=Math.max(0,Math.min(scopes.length-1,index)),id=scopes[i]!.id;
  preload(i);clearTimer();dragging.current=false;
  if(animated&&!reduceMotion&&width&&i!==pageIndex(position.current,width,ids.length)){
   begin();target.current=i;scroll.current?.scrollTo({x:i*width,animated:!!animated&&!reduceMotion});awaitStop();
  }else if(animated&&!reduceMotion&&width&&busy.current){
   begin();target.current=i;scroll.current?.scrollTo({x:i*width,animated:!!animated&&!reduceMotion});awaitStop();
  }else{
   busy.current=false;target.current=null;latest.current=id;setChosen(id);position.current=i*width;scrollX.setValue(position.current);
   if(width){scroll.current?.scrollTo({x:i*width,animated:false});if(offsetKey.current===geometryKey)setPositioned(positionKey(geometryKey,id));}
   adjust(carouselHeight(ids,heights,id,false),notify);if(notify){sync?.emit(owner,frameAt(ids,i,true));onPick?.(id);}
  }
 };
 useEffect(()=>{if(!ids.includes(latest.current??'')){moveTo(carouselIndex(ids,initialId),false,false);}else preload(carouselIndex(ids,latest.current));},[identity]);
 useLayoutEffect(()=>{if(initialId&&ids.includes(initialId)&&initialId!==latest.current){moveTo(carouselIndex(ids,initialId),false,false);}},[initialId]);
 const align=()=>{
  const o=options.current;
  if(o.geometryKey!==geometryKey||width<=0||offsetKey.current===geometryKey||layoutWidth.current!==width||contentWidth.current<width*ids.length-1)return;
  const index=carouselIndex(ids,latest.current??actual),id=ids[index];
  if(!id)return;
  offsetKey.current=geometryKey;clearTimer();dragging.current=false;busy.current=false;target.current=null;position.current=index*width;scrollX.setValue(position.current);
  scroll.current?.scrollTo({x:position.current,animated:false});
  adjust(carouselHeight(ids,heights,id,false),false);setPositioned(positionKey(geometryKey,id));
 };
 useLayoutEffect(()=>{align();},[identity,width]);
 const record=(e:NativeSyntheticEvent<NativeScrollEvent>)=>{position.current=e.nativeEvent.contentOffset.x;if(width)preload(pageIndex(position.current,width,ids.length));if(sync?.owns(owner)&&width)sync.emit(owner,frameAt(ids,position.current/width));if(busy.current&&!dragging.current&&(!sync||sync.owns(owner)))awaitStop();};
 useEffect(()=>sync?.subscribe(owner,frame=>{
  const o=options.current,index=framePosition(o.ids,frame);
  if(index===null||!o.width)return;preload(index);
  clearTimer();dragging.current=false;target.current=null;const x=index*o.width;
  position.current=x;scrollX.setValue(x);scroll.current?.scrollTo({x,animated:false});
  busy.current=!frame.settled;adjust(frame.settled?carouselHeight(o.ids,o.heights,o.ids[Math.round(index)],false):o.maxHeight,frame.settled);
  if(frame.settled){const id=o.ids[Math.round(index)];latest.current=id;setChosen(id);if(offsetKey.current===o.geometryKey)setPositioned(positionKey(o.geometryKey,id));}
 }),[sync,owner,scrollX]);

 if(!scopes.length)return null;
 return <View style={{gap:6}} onLayout={e=>{const w=e.nativeEvent.layout.width;if(w>0&&w!==width){offsetKey.current='';layoutWidth.current=0;contentWidth.current=0;setPositioned('');setHeights({});sized.current=false;lastHeight.current=undefined;scrollX.setValue(page*w);setWidth(w);onViewport?.(w);}}}>
  {width>0&&<Animated.View style={[{overflow:'hidden'},maxHeight?{height}:undefined]}>
  <Animated.ScrollView key={width} ref={scroll} contentOffset={initialOffset} horizontal pagingEnabled nestedScrollEnabled disableIntervalMomentum snapToInterval={width} decelerationRate="fast" scrollEnabled={scopes.length>1} showsHorizontalScrollIndicator={false} contentContainerStyle={{alignItems:'flex-start'}} style={{flexGrow:0,flexShrink:0,minHeight:maxHeight}} onLayout={e=>{if(options.current.geometryKey===geometryKey&&Math.abs(e.nativeEvent.layout.width-width)<=1){layoutWidth.current=width;align();}}} onContentSizeChange={w=>{if(options.current.geometryKey===geometryKey){contentWidth.current=w;align();}}} scrollEventThrottle={16}
   onScrollBeginDrag={()=>{sync?.claim(owner);target.current=null;dragging.current=true;begin();}}
   onScroll={Animated.event([{nativeEvent:{contentOffset:{x:scrollX}}}],{useNativeDriver:true,listener:record})}
   onMomentumScrollBegin={()=>{if(sync&&!sync.owns(owner))return;if(!dragging.current){begin();awaitStop();}}}
   onMomentumScrollEnd={e=>{const x=e.nativeEvent.contentOffset.x;if(!busy.current||dragging.current||sync&&!sync.owns(owner))return;if(target.current!==null&&alignedPage(x,width,scopes.length)!==target.current){awaitStop();return;}settle(x);}}
   onScrollEndDrag={e=>{if(sync&&!sync.owns(owner))return;dragging.current=false;position.current=e.nativeEvent.contentOffset.x;awaitStop();}}>
   {scopes.map((account,i)=>{const ready=mounted.has(account.id)||Math.abs(i-page)<=1;return <View key={account.id} importantForAccessibility={page===i?'auto':'no-hide-descendants'} accessibilityElementsHidden={page!==i} style={{width,paddingHorizontal:1,alignSelf:'flex-start'}} onLayout={ready?e=>{const h=e.nativeEvent.layout.height;if(h>0)setHeights(old=>old[account.id]===h?old:{...old,[account.id]:h});}:undefined}>
    <View style={{height:headerHeight,justifyContent:'center',paddingHorizontal:46}}><Text accessibilityLabel={account.name+' · '+(i+1)+' sur '+scopes.length} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.85} style={{textAlign:'center',fontSize:19,fontWeight:'700'}}>{account.name}</Text></View>
    {scopes.length>1&&<View style={{height:PAGINATION_DOT+8}}/>}
    {ready?renderPage(account.id):<View style={{minHeight:Math.max(0,(maxHeight??headerHeight)-headerHeight-PAGINATION_DOT-8)}}/>}
   </View>})}
  </Animated.ScrollView></Animated.View>}
  {width>0&&scopes.length>1&&<View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={{position:'absolute',top:headerHeight,left:0,right:0,alignItems:'center'}}><View style={{width:paginationWidth(scopes.length),height:PAGINATION_DOT,flexDirection:'row',gap:PAGINATION_STEP-PAGINATION_DOT}}>{scopes.map(p=><View key={p.id} style={{width:PAGINATION_DOT,height:PAGINATION_DOT,borderRadius:4,backgroundColor:'#64647d'}}/>)}<Animated.View style={{position:'absolute',left:0,top:0,width:PAGINATION_DOT,height:PAGINATION_DOT,borderRadius:4,backgroundColor:'#818cf8',transform:[{translateX:dotPosition}]}}/></View></View>}
  {width>0&&scopes.length>1&&<><Pressable accessibilityRole="button" accessibilityLabel={pageNoun+" précédent"} accessibilityState={{disabled:page===0}} disabled={!page} style={{position:'absolute',top:0,left:0,width:44,minHeight:44,alignItems:'center',justifyContent:'center'}} onPress={()=>moveTo((target.current??page)-1,true,true)}><Text style={{fontSize:30,color:'#b0b0c2',opacity:page===0?.25:1}}>‹</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={pageNoun+" suivant"} accessibilityState={{disabled:page>=scopes.length-1}} disabled={page>=scopes.length-1} style={{position:'absolute',top:0,right:0,width:44,minHeight:44,alignItems:'center',justifyContent:'center'}} onPress={()=>moveTo((target.current??page)+1,true,true)}><Text style={{fontSize:30,color:'#b0b0c2',opacity:page>=scopes.length-1?.25:1}}>›</Text></Pressable></>}
 </View>;
}
