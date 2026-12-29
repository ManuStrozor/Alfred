import React,{createContext,useEffect,useRef,useState,useContext,type ReactNode} from 'react';
import {ScrollView,type NativeSyntheticEvent,type NativeScrollEvent} from 'react-native';
import {View,Text,Pressable,usePresentation} from './nativeTheme';
import {pageIndex,carouselIndex} from './carouselGeometry';
type Scope={id:string;name:string};
// A row owns its horizontal gesture: account switching remains available
// on the heading and card background, not on edit/delete swipe strips.
const RowGestureContext=createContext<(active:boolean)=>void>(()=>{});
export const useCarouselRowGesture=()=>useContext(RowGestureContext);

export function AccountCarousel({scopes,initialId,onPick,onActive,renderPage}:{scopes:Scope[];initialId?:string|null;onPick?:(id:string)=>void;onActive?:(id:string|null)=>void;renderPage:(id:string)=>ReactNode}){
 const {reduceMotion}=usePresentation(),ids=scopes.map(s=>s.id),identity=JSON.stringify(ids);
 const [width,setWidth]=useState(0),[chosen,setChosen]=useState(()=>scopes[carouselIndex(ids,initialId)]?.id),[rowOwns,setRowOwns]=useState(false),[heights,setHeights]=useState<Record<string,number>>({});
 const scroll=useRef<ScrollView>(null),offsetKey=useRef(''),latest=useRef(chosen);
 const page=carouselIndex(ids,chosen??initialId),actual=scopes[page]?.id;
 useEffect(()=>{onActive?.(actual??null);},[actual,onActive]);
 const moveTo=(index:number,animated:boolean,notify:boolean)=>{
  if(!scopes.length)return;
  const i=Math.max(0,Math.min(scopes.length-1,index)),id=scopes[i]!.id;latest.current=id;setChosen(id);if(width)scroll.current?.scrollTo({x:i*width,animated:!!animated&&!reduceMotion});if(notify)onPick?.(id);
 };
 useEffect(()=>{if(!ids.includes(latest.current??'')){moveTo(carouselIndex(ids,initialId),false,false);}},[identity]);
 useEffect(()=>{if(initialId&&ids.includes(initialId)&&initialId!==latest.current){moveTo(carouselIndex(ids,initialId),false,false);}},[initialId]);
 const settle=(x:number)=>{const index=pageIndex(x,width,scopes.length),id=scopes[index]?.id;if(id&&latest.current!==id){latest.current=id;setChosen(id);onPick?.(id);}setRowOwns(false);};
 const align=()=>{const key=width+':'+identity;if(width>0&&offsetKey.current!==key){offsetKey.current=key;scroll.current?.scrollTo({x:page*width,animated:false});}};
 if(!scopes.length)return null;
 return <View style={{gap:6}} onLayout={e=>{const w=e.nativeEvent.layout.width;if(w>0&&w!==width){offsetKey.current='';setWidth(w);}}}>
  {width>0&&<ScrollView key={width} ref={scroll} horizontal pagingEnabled nestedScrollEnabled disableIntervalMomentum snapToInterval={width} decelerationRate="fast" scrollEnabled={!rowOwns&&scopes.length>1} showsHorizontalScrollIndicator={false} contentContainerStyle={{alignItems:'flex-start'}} style={heights[actual??'']?{height:heights[actual!]}:undefined} onContentSizeChange={align} onLayout={align} onMomentumScrollEnd={e=>settle(e.nativeEvent.contentOffset.x)} onScrollEndDrag={(e:NativeSyntheticEvent<NativeScrollEvent>)=>{const x=e.nativeEvent.contentOffset.x;if(Math.abs(x-pageIndex(x,width,scopes.length)*width)<1)settle(x);}}>
   {scopes.map((account,i)=><View key={account.id} importantForAccessibility={page===i?'auto':'no-hide-descendants'} accessibilityElementsHidden={page!==i} style={{width,paddingHorizontal:1,alignSelf:'flex-start'}} onLayout={e=>{const h=e.nativeEvent.layout.height;setHeights(old=>old[account.id]===h?old:{...old,[account.id]:h});}}>
    <View style={{minHeight:44,justifyContent:'center',paddingHorizontal:46}}><Text accessibilityLabel={account.name+' · '+(i+1)+' sur '+scopes.length} numberOfLines={2} style={{textAlign:'center',fontSize:19,fontWeight:'700'}}>{account.name}</Text></View>
    {scopes.length>1&&<View style={{flexDirection:'row',justifyContent:'center',gap:6,marginBottom:8}}>{scopes.map((p,j)=><View key={p.id} style={{width:7,height:7,borderRadius:4,backgroundColor:i===j?'#818cf8':'#64647d'}}/>)}</View>}
    <RowGestureContext.Provider value={setRowOwns}>{renderPage(account.id)}</RowGestureContext.Provider>
   </View>)}
  </ScrollView>}
  {width>0&&scopes.length>1&&<><Pressable accessibilityRole="button" accessibilityLabel="Compte précédent" accessibilityState={{disabled:page===0}} disabled={!page} style={{position:'absolute',top:0,left:0,width:44,minHeight:44,alignItems:'center',justifyContent:'center'}} onPress={()=>moveTo(page-1,true,true)}><Text style={{fontSize:30,color:'#b0b0c2',opacity:page===0?.25:1}}>‹</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Compte suivant" accessibilityState={{disabled:page>=scopes.length-1}} disabled={page>=scopes.length-1} style={{position:'absolute',top:0,right:0,width:44,minHeight:44,alignItems:'center',justifyContent:'center'}} onPress={()=>moveTo(page+1,true,true)}><Text style={{fontSize:30,color:'#b0b0c2',opacity:page>=scopes.length-1?.25:1}}>›</Text></Pressable></>}
 </View>;
}
