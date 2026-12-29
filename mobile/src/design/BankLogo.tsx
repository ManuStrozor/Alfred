import React,{useEffect,useState} from 'react';
import {Image} from 'react-native';
import {View} from './nativeTheme';
import {Icon} from './PocketIcons';
import {institutionLogo,type BankBrands} from './bankBrands';
export function BankLogo({institution,brands}:{institution?:string|null;brands:BankBrands}){
 const url=institutionLogo(brands,institution),[failed,setFailed]=useState(false);
 useEffect(()=>setFailed(false),[url]);
 return <View style={{width:36,height:36,borderRadius:11,backgroundColor:url&&!failed?'#ffffff':'#222238',alignItems:'center',justifyContent:'center',overflow:'hidden'}}>{url&&!failed?<Image accessible={false} accessibilityIgnoresInvertColors source={{uri:url}} style={{width:31,height:31}} resizeMode="contain" onError={()=>setFailed(true)}/>:<Icon name="bank"/>}</View>;
}
