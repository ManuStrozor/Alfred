import React,{useEffect,useRef,useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import {openDemoBank, type DemoBankStore,type DemoAction} from './src/data/demoBankStore';
import {formatEUR} from './src/domain/money';
type State=Awaited<ReturnType<DemoBankStore['view']>>;
function Cmd({label,on,disabled}:{label:string;on:()=>void;disabled:boolean}){
 return <Pressable accessibilityRole="button" disabled={disabled} onPress={on} style={{padding:11,opacity:disabled?.5:1,borderRadius:6,borderColor:'#9aa9a2',borderWidth:1}}>
   <Text style={{color:'#145b47',fontWeight:'700'}}>{label}</Text></Pressable>;
}
export function DemoBankPanel({day}:{day:string}){
 const [open,setOpen]=useState(false),[store,setStore]=useState<DemoBankStore|null>(null),[view,setView]=useState<State|null>(null),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false),[reset,setReset]=useState(false);
 const guard=useRef(false);
 useEffect(()=>{if(!open)return;let alive=true;openDemoBank().then(async r=>{const v=await r.view();if(alive){setStore(r);setView(v);}}).catch(()=>{if(alive)setMsg('Impossible d’ouvrir la démonstration. Referme-la puis réessaie.');});return()=>{alive=false}},[open]);
 const run=async(act:DemoAction|'class',id='',assign=false)=>{
  if(!store||guard.current)return;guard.current=true;setBusy(true);
  try{const n=act==='class'?(await store.classify(id,assign),0):await store.perform(act,day);
    setMsg(act==='connect'?'Lecture autorisée pour la banque fictive uniquement.':act==='revoke'?'Autorisation retirée. Le dernier relevé reste visible.':act==='reset'?'Démonstration effacée.':act==='class'?'Classement corrigé, aucun nouveau débit.':n===0?'À jour : aucune nouvelle opération.':n+' nouvelle(s) opération(s).');
  }catch(e){setMsg((e instanceof Error?e.message:'Échec de la synchronisation.')+' Les données précédentes restent intactes.');}
  finally{try{setView(await store.view());}catch{setMsg('Lecture locale impossible. Referme puis rouvre la démonstration.');}setBusy(false);guard.current=false;setReset(false);}
 };
 const meta=view?.meta,allow=!!meta&&meta.status!=='revoked'&&meta.status!=='expired';
 const button=(label:string,action:DemoAction,disabled=false)=><Cmd label={label} disabled={busy||disabled} on={()=>{void run(action)}}/>;
 return <View style={{gap:9,padding:14,backgroundColor:'#eef4f1',borderRadius:10}}>
 <Cmd label={open?'Fermer la banque fictive':'Tester la banque fictive'} disabled={busy} on={()=>{setOpen(!open);setReset(false);setMsg('');if(open){setStore(null);setView(null);}}}/>
 {open&&<><Text style={{fontWeight:'700',fontSize:19}}>Banque fictive · lecture seule</Text>
 <Text>Exemple isolé de tes comptes manuels. Aucune vraie banque, aucun identifiant, aucun virement. Les montants ne sont pas ajoutés à ton budget.</Text>
 {!view&&!msg&&<Text>Ouverture…</Text>}
 {view&&<>{!allow?button(meta?'Réautoriser la lecture fictive':'Autoriser la lecture fictive','connect'):button('Synchroniser le relevé','sync')}
 {!!meta&&<><Text>Autorisation : {allow?'active':meta.status==='expired'?'expirée':'révoquée'}. {meta.status==='error'?'Dernière tentative en échec.':''}</Text>
 {meta.status==='expired'&&<Text>Le dernier relevé est conservé. Réautorise la lecture, puis synchronise pour reprendre.</Text>}
 {meta.last?<Text>Dernier relevé réussi : {new Date(meta.last).toLocaleString('fr-FR')}. Solde comptabilisé au {meta.day.split('-').reverse().join('/')}.</Text>:<Text>Aucun relevé importé.</Text>}</>}
 {view.real!==null&&<><Text style={{fontWeight:'700'}}>Compte lié de démonstration : {formatEUR(view.real)}</Text>
 <Text>Pochette Courses : {formatEUR(view.reserve!)} sur 200,00 €</Text>
 <Text>Disponible hors pochette : {formatEUR(view.available!)}</Text><Text>Opérations importées : {view.transactions.length}</Text>
 {view.transactions.map(t=><View key={t.id} style={{gap:3}}><Text>{t.label} : {formatEUR(t.amountCents)} · {t.pocketAssignments.length?'Courses':'Sans pochette'}</Text>
 <Cmd label={(t.pocketAssignments.length?'Retirer de Courses : ':'Classer dans Courses : ')+t.label} disabled={busy} on={()=>{void run('class',t.id,!t.pocketAssignments.length)}}/></View>)}</>}
 {allow&&<>{!!meta?.revision&&button('Simuler un nouvel achat de 20 €','purchase',meta.revision>=2)}{!!meta?.revision&&meta.revision<3&&button('Tester une expiration en cours de relevé','expire')}{button('Simuler une panne','failure')}{button('Révoquer la lecture fictive','revoke')}</>}
 {meta&&(reset?<>{button('Confirmer l’effacement de la démo','reset')}<Cmd label="Garder la démo" disabled={busy} on={()=>setReset(false)}/></>:<Cmd label="Effacer uniquement la démo" disabled={busy} on={()=>setReset(true)}/>)}</>}
 {!!msg&&<Text accessibilityLiveRegion="polite">{msg}</Text>}</>}
 </View>;
}
