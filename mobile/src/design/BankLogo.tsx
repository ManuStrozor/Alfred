import React,{useMemo,useRef,useState} from 'react';
import {Image,PixelRatio} from 'react-native';
import {View} from './nativeTheme';
import {Icon} from './PocketIcons';
import {bankLogoThumbnail,institutionLogo,type BankBrands} from './bankBrands';

/** Common bank image: request only a thumbnail at the useful display
 * density, retain the provider's aspect ratio, and don't animate dozens of
 * simultaneous image arrivals. On a missing/failed thumbnail, never fetch
 * the unbounded original as a fallback. Only the original URL is persisted. */
export function BankBrandLogo({value,size,borderRadius,fallbackBackground,fallback,flexibleFallback=false}:{value?:unknown;size:number;borderRadius:number;fallbackBackground:string;fallback:React.ReactNode;flexibleFallback?:boolean}){
 const imageSize=Math.max(1,size-5),uri=bankLogoThumbnail(value,imageSize,PixelRatio.get());
 const [failedUri,setFailedUri]=useState<string|null>(null),current=useRef(uri);current.current=uri;
 const source=useMemo(()=>uri?{uri}:null,[uri]),image=!!source&&failedUri!==uri;
 return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{width:size,minHeight:size,...(!flexibleFallback||image?{height:size}:{}),borderRadius,backgroundColor:image?'#ffffff':fallbackBackground,alignItems:'center',justifyContent:'center',overflow:'hidden'}}>{image&&source?<Image accessible={false} accessibilityIgnoresInvertColors source={source} style={{width:imageSize,height:imageSize}} resizeMode="contain" resizeMethod="resize" fadeDuration={0} onError={()=>{if(current.current===uri)setFailedUri(uri);}}/>:fallback}</View>;
}
export function BankLogo({institution,brands}:{institution?:string|null;brands:BankBrands}){
 return <BankBrandLogo value={institutionLogo(brands,institution)} size={36} borderRadius={11} fallbackBackground="#222238" fallback={<Icon name="bank"/>}/>;
}
