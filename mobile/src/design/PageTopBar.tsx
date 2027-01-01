import React,{useSyncExternalStore} from 'react';
import {Platform} from 'react-native';
import {BlurView} from 'expo-blur';
import Svg,{Defs,LinearGradient,Stop,Rect} from 'react-native-svg';
import {View,Text,Pressable,usePresentation} from './nativeTheme';
import {Icon,type IconName} from './PocketIcons';
export const PAGE_TOP_BAR_HEIGHT=60;
// The buttons end 6 dp above the bar bottom. Another 10 dp leaves 16 dp
// below the buttons; the first card starts 6 dp below that backdrop.
export const PAGE_BACKDROP_HEIGHT=PAGE_TOP_BAR_HEIGHT+10;
/** Initial content inset belongs to the scroll container, not the top bar:
 * further scrolling takes content under the transparent fixed chrome. */
export const PAGE_CONTENT_TOP=PAGE_BACKDROP_HEIGHT+6;
/** Only the top bar subscribes to crossings of the initial scroll gap.
 * Scrolling never causes a budget page render just for its backdrop. */
export function createPageTitleBackdrop(){
 let visible=false;
 const listeners=new Set<()=>void>();
 const set=(next:boolean)=>{if(next!==visible){visible=next;listeners.forEach(listener=>listener());}};
 return {
  getSnapshot:()=>visible,
  subscribe(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);}},
  reset:()=>set(false),
  scroll(y:number){if(!Number.isFinite(y))return;if(y>PAGE_CONTENT_TOP-PAGE_BACKDROP_HEIGHT)set(true);else if(y<=4)set(false);},
 };
}
const idleBackdrop={getSnapshot:()=>false,subscribe:()=>()=>{}};
/** SDK 54's Android blur is experimental and uses a much slower software
 * path below Android 12. Keep that path unmounted; a translucent gradient
 * still protects the title on older devices and with reduced motion.
 * A single mild native blur covers the entire top region. A static tint
 * fades through the margin below the buttons without a per-frame mask. */
function TopBarBackdrop({light,reduceMotion,height,topInset}:{light:boolean;reduceMotion:boolean;height:number;topInset:number}){
 const native=!reduceMotion&&(Platform.OS==='ios'||Platform.OS==='android'&&Number(Platform.Version)>=31);
 const fill={position:'absolute' as const,left:0,right:0,top:0,bottom:0};
 const color=light?'#f8fafc':'#0d0d1a',alpha=native?(light ? .32 : .48):(light ? .72 : .76);
 // Hold the tint through the title and controls; fade only in the 16 dp margin.
 const fadeStart=(topInset+PAGE_TOP_BAR_HEIGHT-6)/height;
 return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={{...fill,overflow:'hidden'}}>
  {native&&<BlurView pointerEvents="none" accessible={false} intensity={24} blurReductionFactor={4} experimentalBlurMethod="dimezisBlurView" tint={light?'light':'dark'} style={{...fill,opacity:.8}}/>}
  <Svg pointerEvents="none" width="100%" height={height}><Defs><LinearGradient id="topBarTint" x1="0%" y1="0%" x2="0%" y2="100%"><Stop offset="0%" stopColor={color} stopOpacity={alpha}/><Stop offset={fadeStart} stopColor={color} stopOpacity={alpha}/><Stop offset="100%" stopColor={color} stopOpacity={0}/></LinearGradient></Defs><Rect width="100%" height={height} fill="url(#topBarTint)"/></Svg>
 </View>;
}

function RoundAction({icon,label,run,side}:{icon:IconName;label:string;run:()=>void;side:'left'|'right'}){
 const {light}=usePresentation();
 return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={run} style={{position:'absolute',[side]:16,top:6,width:48,height:48,borderRadius:24,borderWidth:1,borderColor:light?'#cbd5e1':'#3e3d50',backgroundColor:light?'#f1f5f9':'#242435',alignItems:'center',justifyContent:'center',elevation:3}}><Icon name={icon} color={light?'#334155':'#f1f5f9'} size={23}/></Pressable>;
}
export function PageTopBar({title,topInset,leftInset,rightInset,onBack,onMenu,blocked=false,hidden=false,backdrop=idleBackdrop,reduceMotion=false}:{title?:string;topInset:number;leftInset:number;rightInset:number;onBack?:()=>void;onMenu?:()=>void;blocked?:boolean;hidden?:boolean;backdrop?:Pick<ReturnType<typeof createPageTitleBackdrop>,'subscribe'|'getSnapshot'>;reduceMotion?:boolean}){
 const {light}=usePresentation(),inactive=blocked||hidden,overlap=useSyncExternalStore(backdrop.subscribe,backdrop.getSnapshot,backdrop.getSnapshot),height=topInset+PAGE_BACKDROP_HEIGHT;
 return <View pointerEvents={inactive?'none':'box-none'} accessibilityElementsHidden={inactive} importantForAccessibility={inactive?'no-hide-descendants':'auto'} style={{position:'absolute',top:0,left:0,right:0,height,zIndex:12,opacity:hidden?0:1}}>
  {overlap&&!inactive&&<TopBarBackdrop light={light} reduceMotion={reduceMotion} height={height} topInset={topInset}/>}
  <View pointerEvents="box-none" style={{position:'absolute',top:topInset,left:leftInset,right:rightInset,height:PAGE_TOP_BAR_HEIGHT}}>
   {!!title&&<View pointerEvents="none" style={{position:'absolute',left:72,right:72,top:0,bottom:0,justifyContent:'center'}}><Text accessibilityRole="header" accessibilityLabel={title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.65} style={{fontSize:20,fontWeight:'700',textAlign:'center',textShadowColor:light?'#f8fafc':'#0d0d1a',textShadowOffset:{width:0,height:1},textShadowRadius:5}}>{title}</Text></View>}
   {onBack&&<RoundAction icon="back" label="Retour" side="left" run={onBack}/>}
   {onMenu&&<RoundAction icon="menu" label="Ouvrir le menu" side="right" run={onMenu}/>}
  </View>
 </View>;
}
