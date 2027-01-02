import React,{useEffect,useRef,useState} from 'react';
import {AppState} from 'react-native';
import {BottomSheet} from './AlertPanel';
import {Button,ListRow,Toggle} from './components';
import {Text} from './nativeTheme';
import type {BankConnection} from '../data/bankSync';
import {availableAutomaticBank,officialBankPackage,type AutomaticBankState,type AutomaticBankSelection} from '../data/automaticBankPolicy';
import {automaticBankAvailable,automaticBankState,configureAutomaticBanks,openBankNotificationAccess} from '../data/automaticBankNative';
export function AutomaticBankSyncPanel({connections,pending,saving}:{connections:BankConnection[];pending:boolean;saving:boolean}){
 const [state,setState]=useState<AutomaticBankState|null>(null),[editing,edit]=useState(false),[enabled,setEnabled]=useState(false),[selections,setSelections]=useState<AutomaticBankSelection[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const applying=useRef(false),mounted=useRef(false),latest=useRef({connections,pending,saving});latest.current={connections,pending,saving};
 const read=async()=>{if(applying.current)return;try{const current=await automaticBankState();if(mounted.current&&!applying.current)setState(current);}catch{if(mounted.current)setError('Synchronisation automatique indisponible.');}};
 useEffect(()=>{mounted.current=true;const sub=AppState.addEventListener('change',value=>{if(value==='active')void read();});void read();return()=>{mounted.current=false;sub.remove();};},[connections]);
 if(!automaticBankAvailable)return null;
 const locked=saving||busy,controlsLocked=locked||pending;
 const open=()=>{if(!state||controlsLocked)return;setEnabled(state.enabled);setSelections(state.selections.filter(s=>connections.some(b=>b.institution===s.institution)));setError('');edit(true);};
 const activeSelection=state?.selections.some(s=>connections.some(b=>b.institution===s.institution&&officialBankPackage(b.institution)===s.packageId&&!availableAutomaticBank(b,state).reason));
 const value=state?(state.enabled?state.access?(activeSelection?'Activée':'À configurer'):'Accès Android requis':'Désactivée'):error?'Indisponible':'Vérification…';
 const apply=async()=>{if(applying.current||controlsLocked)return;applying.current=true;setBusy(true);setError('');try{
  const current=await automaticBankState(),fresh=latest.current;if(fresh.pending||fresh.saving)throw Error('Attends la fin de la connexion bancaire.');
  const picked=selections.filter(s=>fresh.connections.some(b=>b.institution===s.institution&&officialBankPackage(b.institution)===s.packageId&&!availableAutomaticBank(b,current).reason));
  if(enabled&&(!current.access||!picked.length||picked.length!==selections.length))throw Error(!current.access?'Autorise l’accès aux notifications dans Android.':'Choisis une banque connectée avec son application installée.');
  const saved=await configureAutomaticBanks(enabled,enabled?picked:selections.filter(s=>fresh.connections.some(b=>b.institution===s.institution&&officialBankPackage(b.institution)===s.packageId)));
  if(!mounted.current)return;setState(saved);if(saved.enabled!==enabled||enabled&&!saved.access)throw Error('Réglage non confirmé.');edit(false);
 }catch(e){if(mounted.current)setError(e instanceof Error?e.message:'Impossible d’enregistrer le réglage.');}finally{applying.current=false;if(mounted.current)setBusy(false);}};
 return <><ListRow disabled={!state||controlsLocked} onPress={open} accessibilityLabel={'Synchronisation automatique · '+value}><Text style={{flex:1,minWidth:0}}>Synchronisation automatique</Text><Text>{value} ›</Text></ListRow>
 {editing&&state&&<BottomSheet title="Synchronisation automatique" close={()=>{if(!locked)edit(false);}} dismissible={!locked}>
 <Toggle label="Sur notification bancaire" selected={enabled} disabled={controlsLocked} run={()=>setEnabled(x=>!x)}/>
 <Text style={{color:'#b0b0c2'}}>Alfred actualise une banque sélectionnée lorsqu’elle émet une notification. Le contenu de la notification n’est ni lu ni partagé.</Text>
 {enabled&&<><Text style={{fontWeight:'700'}}>Banques concernées</Text>{connections.length===0&&<Text>Aucune banque connectée.</Text>}{connections.map(b=>{const {packageId,reason}=availableAutomaticBank(b,state),selected=selections.some(x=>x.institution===b.institution),unavailable=!!reason||!packageId;return <Toggle key={b.institution} label={b.institution} selected={selected} disabled={controlsLocked||unavailable&&!selected} subtitle={reason} run={()=>setSelections(xs=>xs.some(x=>x.institution===b.institution)?xs.filter(x=>x.institution!==b.institution):packageId?[...xs,{institution:b.institution,packageId}]:xs)}/>;})}
 <Text style={{color:'#b0b0c2'}}>L’autorisation Android couvre toutes les notifications ; Alfred n’utilise que l’origine des banques sélectionnées. L’actualisation dépend du réseau et de la batterie.</Text>
 {!state.access&&<Button label="Autoriser dans Android" secondary disabled={controlsLocked} onPress={()=>{void openBankNotificationAccess().catch(e=>{setError(e.message);});}}/>}
 {state.access&&<Text style={{color:'#b0b0c2'}}>Accès Android autorisé.</Text>}</>}
 {!!error&&<Text accessibilityRole="alert" style={{color:'#f87171'}}>{error}</Text>}
 <Button label="Appliquer" disabled={controlsLocked} onPress={()=>{void apply();}}/>
 </BottomSheet>}</>;
}
