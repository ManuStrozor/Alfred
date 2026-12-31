import React from 'react';
import {View,Text,Pressable,usePresentation} from './nativeTheme';
import {Icon,type IconName} from './PocketIcons';
export const PAGE_TOP_BAR_HEIGHT=60;
/** Initial content inset belongs to the scroll container, not the top bar:
 * further scrolling takes content under the transparent fixed chrome. */
export const PAGE_CONTENT_TOP=PAGE_TOP_BAR_HEIGHT+8;
function RoundAction({icon,label,run,side}:{icon:IconName;label:string;run:()=>void;side:'left'|'right'}){
 const {light}=usePresentation();
 return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={run} style={{position:'absolute',[side]:16,top:6,width:48,height:48,borderRadius:24,borderWidth:1,borderColor:light?'#cbd5e1':'#3e3d50',backgroundColor:light?'#f1f5f9':'#242435',alignItems:'center',justifyContent:'center',elevation:3}}><Icon name={icon} color={light?'#334155':'#f1f5f9'} size={23}/></Pressable>;
}
export function PageTopBar({title,topInset,leftInset,rightInset,onBack,onMenu,blocked=false,hidden=false}:{title?:string;topInset:number;leftInset:number;rightInset:number;onBack?:()=>void;onMenu?:()=>void;blocked?:boolean;hidden?:boolean}){
 const {light}=usePresentation(),inactive=blocked||hidden;
 return <View pointerEvents={inactive?'none':'box-none'} accessibilityElementsHidden={inactive} importantForAccessibility={inactive?'no-hide-descendants':'auto'} style={{position:'absolute',top:topInset,left:leftInset,right:rightInset,height:PAGE_TOP_BAR_HEIGHT,zIndex:12,opacity:hidden?0:1}}>
  {!!title&&<View pointerEvents="none" style={{position:'absolute',left:72,right:72,top:0,bottom:0,justifyContent:'center'}}><Text accessibilityRole="header" accessibilityLabel={title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.65} style={{fontSize:20,fontWeight:'700',textAlign:'center',textShadowColor:light?'#f8fafc':'#0d0d1a',textShadowOffset:{width:0,height:1},textShadowRadius:5}}>{title}</Text></View>}
  {onBack&&<RoundAction icon="back" label="Retour" side="left" run={onBack}/>}
  {onMenu&&<RoundAction icon="menu" label="Ouvrir le menu" side="right" run={onMenu}/>}
 </View>;
}
