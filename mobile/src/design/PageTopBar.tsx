import React,{useSyncExternalStore} from 'react';
import {Platform} from 'react-native';
import {BlurView} from 'expo-blur';
import {View,Text,Pressable,usePresentation} from './nativeTheme';
import {Icon,type IconName} from './PocketIcons';
export const PAGE_TOP_BAR_HEIGHT=60;
/** Initial content inset belongs to the scroll container, not the top bar:
 * further scrolling takes content under the transparent fixed chrome. */
export const PAGE_CONTENT_TOP=PAGE_TOP_BAR_HEIGHT+8;
/** The title alone subscribes to crossings of the initial scroll gap.
 * Scrolling never causes a budget page render just for its backdrop. */
export function createPageTitleBackdrop(){
 let visible=false;
 const listeners=new Set<()=>void>();
 const set=(next:boolean)=>{if(next!==visible){visible=next;listeners.forEach(listener=>listener());}};
 return {
  getSnapshot:()=>visible,
  subscribe(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);}},
  reset:()=>set(false),
  scroll(y:number){if(!Number.isFinite(y))return;if(y>PAGE_CONTENT_TOP-PAGE_TOP_BAR_HEIGHT)set(true);else if(y<=4)set(false);},
 };
}
const idleBackdrop={getSnapshot:()=>false,subscribe:()=>()=>{}};
/** SDK 54's Android blur is experimental and uses a much slower software
 * path below Android 12. Keep that path unmounted; a translucent tint still
 * protects the title on older devices and with reduced motion. */
function TitleBackdrop({light,reduceMotion}:{light:boolean;reduceMotion:boolean}){
 const native=!reduceMotion&&(Platform.OS==='ios'||Platform.OS==='android'&&Number(Platform.Version)>=31);
 const fill={position:'absolute' as const,left:0,right:0,top:0,bottom:0};
 return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={{...fill,top:6,bottom:6,borderRadius:24,overflow:'hidden'}}>
  {native&&<BlurView pointerEvents="none" accessible={false} intensity={44} blurReductionFactor={4} experimentalBlurMethod="dimezisBlurView" tint={light?'light':'dark'} style={fill}/>}
  <View pointerEvents="none" accessible={false} style={{...fill,backgroundColor:light?(native?'rgba(248,250,252,0.32)':'rgba(248,250,252,0.72)'):(native?'rgba(13,13,26,0.48)':'rgba(13,13,26,0.76)')}}/>
 </View>;
}

function RoundAction({icon,label,run,side}:{icon:IconName;label:string;run:()=>void;side:'left'|'right'}){
 const {light}=usePresentation();
 return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={run} style={{position:'absolute',[side]:16,top:6,width:48,height:48,borderRadius:24,borderWidth:1,borderColor:light?'#cbd5e1':'#3e3d50',backgroundColor:light?'#f1f5f9':'#242435',alignItems:'center',justifyContent:'center',elevation:3}}><Icon name={icon} color={light?'#334155':'#f1f5f9'} size={23}/></Pressable>;
}
export function PageTopBar({title,topInset,leftInset,rightInset,onBack,onMenu,blocked=false,hidden=false,backdrop=idleBackdrop,reduceMotion=false}:{title?:string;topInset:number;leftInset:number;rightInset:number;onBack?:()=>void;onMenu?:()=>void;blocked?:boolean;hidden?:boolean;backdrop?:Pick<ReturnType<typeof createPageTitleBackdrop>,'subscribe'|'getSnapshot'>;reduceMotion?:boolean}){
 const {light}=usePresentation(),inactive=blocked||hidden,overlap=useSyncExternalStore(backdrop.subscribe,backdrop.getSnapshot,backdrop.getSnapshot);
 return <View pointerEvents={inactive?'none':'box-none'} accessibilityElementsHidden={inactive} importantForAccessibility={inactive?'no-hide-descendants':'auto'} style={{position:'absolute',top:topInset,left:leftInset,right:rightInset,height:PAGE_TOP_BAR_HEIGHT,zIndex:12,opacity:hidden?0:1}}>
  {!!title&&<View pointerEvents="none" style={{position:'absolute',left:72,right:72,top:0,bottom:0,justifyContent:'center'}}>{overlap&&!inactive&&<TitleBackdrop light={light} reduceMotion={reduceMotion}/>}<Text accessibilityRole="header" accessibilityLabel={title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.65} style={{fontSize:20,fontWeight:'700',textAlign:'center',textShadowColor:light?'#f8fafc':'#0d0d1a',textShadowOffset:{width:0,height:1},textShadowRadius:5}}>{title}</Text></View>}
  {onBack&&<RoundAction icon="back" label="Retour" side="left" run={onBack}/>}
  {onMenu&&<RoundAction icon="menu" label="Ouvrir le menu" side="right" run={onMenu}/>}
 </View>;
}
