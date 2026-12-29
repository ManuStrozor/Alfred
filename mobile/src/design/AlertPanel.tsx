import React from 'react';
import {ActivityIndicator,ScrollView} from 'react-native';
import {Text,View,Pressable,usePresentation} from './nativeTheme';
export type AlertKind='notice'|'error'|'progress';
export function AlertPanel({kind,message,bottom=12,close}:{kind:AlertKind;message:string;bottom?:number;close:()=>void}){
 const {light}=usePresentation(),error=kind==='error',progress=kind==='progress',color=error?(light?'#b91c1c':'#f87171'):light?'#047857':'#34d399';
 return <View pointerEvents="box-none" style={{position:'absolute',left:14,right:14,bottom,zIndex:50}}><View accessibilityLiveRegion={error?'assertive':'polite'} style={{backgroundColor:'#242435',borderRadius:26,borderWidth:1,borderColor:'#3e3d50',paddingHorizontal:18,paddingTop:6,paddingBottom:16,alignItems:'center',gap:10,elevation:12}}>
 <View style={{width:32,height:4,borderRadius:3,backgroundColor:'#64647d'}}/>
 {progress?<ActivityIndicator color={light?'#4338ca':'#818cf8'} size="small"/>:<Text accessibilityLabel={error?'Alerte':'Confirmation'} style={{color,fontSize:32,fontWeight:'700',lineHeight:42}}>{error?'×':'✓'}</Text>}
 <ScrollView style={{width:'100%',maxHeight:160,flexGrow:0}} keyboardShouldPersistTaps="handled"><Text accessibilityRole={error?'alert':undefined} style={{textAlign:'center',fontWeight:'600',lineHeight:21}}>{message}</Text></ScrollView>
 {!progress&&<Pressable accessibilityRole="button" accessibilityLabel="Fermer le message" onPress={close} style={{alignSelf:'stretch',alignItems:'center',justifyContent:'center',minHeight:44,borderRadius:25,backgroundColor:'#292843'}}><Text style={{color:'#a5b4fc',fontWeight:'700'}}>Fermer</Text></Pressable>}
 </View></View>;
}
