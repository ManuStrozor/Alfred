import React,{useEffect,useRef,useState} from 'react';
import {AccessibilityInfo,AppState,Image,Linking,Platform} from 'react-native';
import {type LiveRepository} from '../data/liveBank';
import {budgetPrefs,saveBudgetPrefs} from '../data/dailyBudget';
import {stableUi,type UiProfile} from './uiProfile';
import {suspendShareForAmountMask} from './ChatGptConnector';
import {launcherIconOptions,getLauncherIcon,setLauncherIcon,launcherIconAvailable,type LauncherIconId} from './LauncherIcon';
import {BottomSheet} from './AlertPanel';
import {Card,List,ListRow,Button,Radio,Toggle} from './components';
import {Text,View,Pressable} from './nativeTheme';

type PrefKey='theme'|'hideAmounts'|'hideNavLabels'|'cardShadows'|'reduceMotion'|'recent'|'hideNavOnScroll';
type Setting=PrefKey|'launcherIcon';
type Props={profile:UiProfile;saving:boolean;save:(fn:(r:LiveRepository)=>Promise<void>,message:string)=>Promise<boolean>};
const names:Record<Setting,string>={
 theme:'Thème',hideAmounts:'Masquer les montants',hideNavLabels:'Libellés de navigation',cardShadows:'Ombres des cartes',reduceMotion:'Animations',recent:'Transactions récentes',hideNavOnScroll:'Masquer la barre de navigation au défilement',launcherIcon:'Icône de l’application'
};
const onOff=(enabled:boolean|undefined)=>enabled?'Activé':'Désactivé';
const settingValues=(profile:UiProfile,icon:string):Record<Setting,string>=>({
 theme:profile.theme==='dark'?'Sombre':profile.theme==='light'?'Clair':'Système',hideAmounts:onOff(profile.hideAmounts),hideNavLabels:profile.hideNavLabels?'Masqués':'Visibles',cardShadows:profile.cardShadows?'Activées':'Désactivées',reduceMotion:profile.reduceMotion?'Réduites':'Complètes',recent:String(profile.recent),hideNavOnScroll:onOff(profile.hideNavOnScroll),launcherIcon:icon
});
export function DisplaySettingsPanel({profile,save,saving}:Props){
 const [edit,setEdit]=useState<Setting|null>(null),[draft,setDraft]=useState(profile),[applying,setApplying]=useState(false),[preferenceError,setPreferenceError]=useState('');
 const [icon,setIcon]=useState<LauncherIconId|null>(null),[draftIcon,setDraftIcon]=useState<LauncherIconId|null>(null),[iconLoading,setIconLoading]=useState(false),[iconError,setIconError]=useState(''),[iconNotice,setIconNotice]=useState('');
 const mounted=useRef(false),epoch=useRef(0),inFlight=useRef(false);
 const locked=saving||applying;
 const [systemReduced,setSystemReduced]=useState<boolean|null>(null),[systemSettingsError,setSystemSettingsError]=useState(false);
 const motionEpoch=useRef(0);
 useEffect(()=>{
  if(edit!=='reduceMotion'||Platform.OS!=='android')return;
  let active=true;
  const refresh=async()=>{
   const token=++motionEpoch.current;
   try{const reduced=await AccessibilityInfo.isReduceMotionEnabled();if(active&&token===motionEpoch.current)setSystemReduced(reduced);}
   catch{if(active&&token===motionEpoch.current)setSystemReduced(null);}
  };
  setSystemReduced(null);setSystemSettingsError(false);
  const event=AccessibilityInfo.addEventListener('reduceMotionChanged',reduced=>{motionEpoch.current++;if(active)setSystemReduced(reduced);});
  const resume=AppState.addEventListener('change',state=>{if(state==='active')void refresh();});
  void refresh();
  return()=>{active=false;motionEpoch.current++;event.remove();resume.remove();};
 },[edit]);
 const openSystemMotion=async()=>{
  setSystemSettingsError(false);
  try{await Linking.sendIntent('android.settings.ACCESSIBILITY_SETTINGS');}catch{setSystemSettingsError(true);}
 };
 const readIcon=async(select=false)=>{
  if(!launcherIconAvailable||inFlight.current)return;
  const token=++epoch.current;setIconLoading(true);setIconError('');
  try{
   const value=await getLauncherIcon();
   if(mounted.current&&token===epoch.current){setIcon(value);if(select)setDraftIcon(value);}
  }catch{if(mounted.current&&token===epoch.current){setIcon(null);setIconError('Icône actuelle non vérifiée. Réessaie.');}}
  finally{if(mounted.current&&token===epoch.current)setIconLoading(false);}
 };
 useEffect(()=>{
  mounted.current=true;void readIcon();
  const sub=AppState.addEventListener('change',state=>{if(state==='active')void readIcon();});
  return()=>{mounted.current=false;epoch.current++;sub.remove();};
 },[]);
 const open=(key:Setting)=>{
  if(inFlight.current||saving)return;
  setDraft(profile);setEdit(key);setIconNotice('');setPreferenceError('');
  if(key==='launcherIcon'){setDraftIcon(icon);void readIcon(true);}
 };
 const close=()=>{if(!inFlight.current&&!saving)setEdit(null);};
 const set=(patch:Partial<Pick<UiProfile,PrefKey>>)=>setDraft(old=>({...old,...patch}));
 const apply=async()=>{
  if(locked||inFlight.current||!edit)return;
  const key=edit;
  if(key==='launcherIcon'){
   const desired=draftIcon;if(!launcherIconAvailable||iconLoading||!icon||!desired)return;
   if(desired===icon){close();return;}
   inFlight.current=true;setApplying(true);++epoch.current;setIconError('');setIconNotice('');
   try{
    await setLauncherIcon(desired);
    const actual=await getLauncherIcon();
    if(!mounted.current)return;
    setIcon(actual);setDraftIcon(actual);
    if(actual!==desired){setIconError('Le changement d’icône n’a pas été confirmé.');return;}
    setIconNotice('Icône enregistrée. Le lanceur peut mettre un instant à l’afficher.');setEdit(null);
   }catch{if(mounted.current){setIcon(null);setIconError('Le changement d’icône n’a pas été confirmé. Vérifie l’icône puis réessaie.');}}
   finally{inFlight.current=false;if(mounted.current)setApplying(false);}
   return;
  }
  inFlight.current=true;setApplying(true);setPreferenceError('');
  try{
   // Apply just the chosen field to the current persisted profile in the
   // serialized local lane. A stale panel cannot overwrite another setting.
   const value=draft[key];
   const ok=await save(async r=>{
    const current=stableUi(budgetPrefs(await r.getPreferencesJson()));
    if(key==='hideAmounts'&&value!==current.hideAmounts)await suspendShareForAmountMask(value===true);
    await saveBudgetPrefs(r,{uiProfile:{...current,[key]:value}});
   },'Affichage enregistré.');
   if(ok&&mounted.current)setEdit(null);
  }catch{if(mounted.current)setPreferenceError('Le réglage n’a pas été enregistré. Réessaie.');}
  finally{inFlight.current=false;if(mounted.current)setApplying(false);}
 };
 const option=launcherIconOptions.find(x=>x.id===icon);
 const values=settingValues(profile,!launcherIconAvailable?'Indisponible':iconLoading?'Vérification…':option?.label??'À vérifier');
 const chips={flexDirection:'row' as const,flexWrap:'wrap' as const,gap:8};
 return <Card title="Affichage"><List>{(Object.keys(names) as Setting[]).map(key=><ListRow key={key} accessibilityLabel={names[key]+' · '+values[key]} disabled={locked} onPress={()=>open(key)}><Text style={{flex:1,minWidth:0}}>{names[key]}</Text><Text>{values[key]} ›</Text></ListRow>)}</List>
 {iconNotice&&<Text accessibilityLiveRegion="polite" style={{color:'#b0b0c2'}}>{iconNotice}</Text>}
 {edit&&<BottomSheet title={names[edit]} close={close} dismissible={!locked}>
 {edit==='theme'&&<View style={chips}>{([['dark','Sombre'],['light','Clair'],['system','Système']] as const).map(([x,label])=><Radio key={x} label={label} selected={draft.theme===x} disabled={locked} run={()=>set({theme:x})}/>)}</View>}
 {edit==='hideAmounts'&&<Toggle label="Masquer les montants" selected={draft.hideAmounts} disabled={locked} run={()=>set({hideAmounts:!draft.hideAmounts})}/>}
 {edit==='hideNavLabels'&&<Toggle label="Masquer les libellés de navigation" selected={draft.hideNavLabels} disabled={locked} run={()=>set({hideNavLabels:!draft.hideNavLabels})}/>}
 {edit==='cardShadows'&&<Toggle label="Ombres des cartes" selected={!!draft.cardShadows} disabled={locked} run={()=>set({cardShadows:!draft.cardShadows})}/>}
 {edit==='reduceMotion'&&<><Toggle label="Réduire les animations" selected={draft.reduceMotion} disabled={locked} run={()=>set({reduceMotion:!draft.reduceMotion})}/>
 {Platform.OS==='android'&&systemReduced===true&&<><Text accessibilityRole="alert" style={{color:'#f87171'}}>Android réduit les animations. Ce réglage système reste prioritaire pour les animations qui le respectent, même si Alfred est en mode complet.</Text>{typeof Linking.sendIntent==='function'&&<Button label="Réglages d’accessibilité Android" secondary disabled={locked} onPress={()=>{void openSystemMotion();}}/>}{systemSettingsError&&<Text>Impossible d’ouvrir les réglages. Ouvre Accessibilité dans les paramètres Android.</Text>}</>}
 </>}
 {edit==='recent'&&<View style={chips}>{Array.from({length:10},(_,i)=>i+1).map(n=><Radio key={n} label={String(n)} selected={draft.recent===n} disabled={locked} run={()=>set({recent:n})}/>)}</View>}
 {edit==='hideNavOnScroll'&&<><Toggle label="Masquer au défilement" selected={!!draft.hideNavOnScroll} disabled={locked} run={()=>set({hideNavOnScroll:!draft.hideNavOnScroll})}/><Text style={{color:'#b0b0c2'}}>La barre réapparaît en remontant la page. Elle reste visible avec un lecteur d’écran.</Text></>}
 {edit==='launcherIcon'&&<>
  {!launcherIconAvailable?<Text>Ce réglage n’est pas disponible sur cet appareil.</Text>:<>
  {iconLoading&&<Text>Vérification de l’icône actuelle…</Text>}
  {!!iconError&&<><Text accessibilityRole="alert" style={{color:'#f87171'}}>{iconError}</Text><Button label="Réessayer" secondary disabled={locked||iconLoading} onPress={()=>{void readIcon(true);}}/></>}
  <View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:8}}>{launcherIconOptions.map(x=><Pressable key={x.id} accessibilityRole="radio" accessibilityLabel={x.label} accessibilityState={{checked:draftIcon===x.id,disabled:locked||iconLoading||!icon}} disabled={locked||iconLoading||!icon} onPress={()=>setDraftIcon(x.id)} style={{width:'30%',minHeight:92,alignItems:'center',justifyContent:'center',gap:6,padding:6,borderRadius:14,backgroundColor:'#222238',borderWidth:2,borderColor:draftIcon===x.id?'#818cf8':'transparent'}}><Image accessible={false} source={x.image} resizeMode="contain" style={{width:60,height:60}}/><Text style={{textAlign:'center'}}>{x.label}</Text></Pressable>)}</View>
  <Text style={{color:'#b0b0c2'}}>L’icône change uniquement sur le lanceur Android. Le changement peut apparaître avec un léger délai.</Text></>}
 </>}
 {edit!=='launcherIcon'&&!!preferenceError&&<Text accessibilityRole="alert" style={{color:'#f87171'}}>{preferenceError}</Text>}
 <Button label="Appliquer" disabled={locked||edit==='launcherIcon'&&(!launcherIconAvailable||iconLoading||!icon||!draftIcon)} onPress={()=>{void apply();}}/>
 </BottomSheet>}
 </Card>;
}
