import React,{useEffect,useRef,useState} from 'react';
import {AppState,Linking} from 'react-native';
import {Card,List,ListRow,Button,Radio,Toggle} from './components';
import {Text,View} from './nativeTheme';
import {BottomSheet} from './AlertPanel';
import {reminderState,requestReminderPermission,remindersAvailable,type ReminderState} from './ReminderBridge';
import {REMINDER_LEADS,type ReminderLead} from './pocketReminders';
import type {LocalSnapshot} from '../data/localRefresh';

export function ReminderSettingsPanel({snapshot,saving,configure}:{snapshot:LocalSnapshot|null;saving:boolean;configure:(enabled:boolean,lead:ReminderLead)=>Promise<ReminderState>}){
 const [state,setState]=useState<ReminderState|null>(null),[editing,setEditing]=useState(false),[applying,setApplying]=useState(false),[error,setError]=useState('');
 const [enabled,setEnabled]=useState(false),[lead,setLead]=useState<ReminderLead>(3),mounted=useRef(false),busy=useRef(false),latest=useRef({snapshot,saving});latest.current={snapshot,saving};
 useEffect(()=>{
  mounted.current=true;
  const read=async()=>{if(busy.current)return;try{const value=await reminderState();if(mounted.current&&!busy.current)setState(value);}catch{if(mounted.current)setError('Rappels indisponibles.');}};
  const sub=AppState.addEventListener('change',s=>{if(s==='active')void read();});void read();
  return()=>{mounted.current=false;sub.remove();};
 },[snapshot]);
 const open=()=>{if(!state||busy.current||saving)return;setEnabled(state.enabled);setLead(state.lead);setError('');setEditing(true);};
 const apply=async()=>{
  if(busy.current||saving)return;busy.current=true;setApplying(true);setError('');
  try{
   if(enabled&&!await requestReminderPermission()){const current=await reminderState();if(mounted.current){setState(current);setError('Les notifications Android sont refusées. Autorise-les pour activer les rappels.');}return;}
   // Permission round-trip may have changed the snapshot; never configure
   // from an old render or during a concurrent mutation.
   const current=latest.current;if(enabled&&!current.snapshot)throw Error('Attends la fin de l’actualisation, puis réessaie.');
   const result=await configure(enabled,lead);
   if(!mounted.current)return;
   setState(result);
   if(result.enabled!==enabled||result.lead!==lead||!result.healthy||enabled&&!result.allowed){setError('Le réglage ou la planification n’a pas été confirmé. Réessaie.');return;}
   setEditing(false);
  }catch(e){if(mounted.current)setError(e instanceof Error?e.message:'Impossible de programmer les rappels.');}
  finally{busy.current=false;if(mounted.current)setApplying(false);}
 };
 if(!remindersAvailable)return null;
 const locked=saving||applying;
 const value=state?(state.enabled?state.allowed?(state.healthy?`${state.lead} j avant`:'À actualiser'):'Non autorisées':'Désactivés'):error?'Indisponibles':'Vérification…';
 return <Card title="Notifications"><List><ListRow disabled={locked||!state} accessibilityLabel={'Rappels d’échéance · '+value} onPress={open}><Text style={{flex:1,minWidth:0}}>Échéances des pochettes</Text><Text>{value} ›</Text></ListRow></List>
 {editing&&<BottomSheet title="Échéances des pochettes" close={()=>{if(!locked)setEditing(false);}} dismissible={!locked}>
  <Toggle label="Rappels d’échéance" selected={enabled} disabled={locked} run={()=>setEnabled(x=>!x)}/>
  {enabled&&<><Text>Me prévenir avant l’échéance</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{REMINDER_LEADS.map(n=><Radio key={n} label={n===1?'1 jour':n+' jours'} selected={lead===n} disabled={locked} run={()=>setLead(n)}/>)}</View><Text style={{color:'#b0b0c2'}}>Seules les pochettes avec une date configurée font l’objet d’un rappel. Le rappel est prévu vers 9 h (heure de Paris), selon Android ; aucun montant n’est affiché.</Text></>}
  {!!error&&<Text accessibilityRole="alert" style={{color:'#f87171'}}>{error}</Text>}
  {enabled&&state&&!state.allowed&&<Button label="Paramètres Android" secondary disabled={locked} onPress={()=>{void Linking.openSettings().catch(()=>setError('Impossible d’ouvrir les paramètres Android.'));}}/>}
  <Button label="Appliquer" disabled={locked||enabled&&!snapshot} onPress={()=>{void apply();}}/>
 </BottomSheet>}
 </Card>;
}
