import {historyStart} from './src/design/operationList';
import React,{useEffect,useRef,useState} from 'react';
import {Alert,Linking,Pressable,Text,TextInput,View} from 'react-native';
import {savedPair,savePair,forget,rpc,type Pair,originOK} from './src/data/privateBank';
import {type LiveRepository,type Statement} from './src/data/liveBank';
type Acct={key:string;label:string;currency:string};
const button=(name:string,run:()=>void,disabled=false)=><Pressable key={name} accessibilityRole="button" disabled={disabled} onPress={run} style={{padding:12,minHeight:44,backgroundColor:'#fff',borderRadius:8,opacity:disabled?.5:1}}><Text style={{fontWeight:'700',color:'#164e44'}}>{name}</Text></Pressable>;
export function LiveBankPanel({repo,commit,locked,hiddenReferences=[]}:{repo:LiveRepository;commit:(s:Statement)=>Promise<number|null>;locked:boolean;hiddenReferences?:string[]}){
 const [pair,pairing]=useState<Pair|null>(null),[url,setUrl]=useState(''),[token,secret]=useState(''),[busy,wait]=useState(false),latch=useRef(false);
 const [banks,setBanks]=useState<string[]>([]),[query,search]=useState(''),[accts,accounts]=useState<Acct[]>([]),[status,mark]=useState('none'),[msg,note]=useState(''),[entries,show]=useState<Statement|null>(null),[days,setDays]=useState<30|60|90>(90),[advanced,setAdvanced]=useState(false);
 useEffect(()=>{savedPair().then(x=>{if(x)pairing(x);}).catch(()=>note('Impossible de lire le coffre du téléphone.'));},[]);
 const run=(fn:()=>Promise<void>)=>{if(latch.current||locked)return;latch.current=true;wait(true);note('');void fn().catch(e=>note(e?.message||'Connexion indisponible.')).finally(()=>{latch.current=false;wait(false);});};
 const refresh=async(p:Pair,finish=false)=>{const r=await rpc(p,finish?'finish':'status');if(!['active','none','expired'].includes(r.status)||!Array.isArray(r.accounts))throw Error('Retour des comptes invalide.');mark(r.status);accounts(r.accounts);};
 const act=(label:string,fn:()=>Promise<void>)=>button(label,()=>run(fn),busy||locked);
 const fetchHistory=async(a:Acct,expanded:boolean)=>{
  if(!pair)return;
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date());
  const since=await repo.since(a.key), requested=historyStart(today,days);
  // New accounts use selected period. Existing normal sync retains continuity;
  // explicit expanded read never shortens a required overlap.
  const from=expanded?(since&&since<requested?since:requested):(since??requested);
  if(from<historyStart(today,90))throw Error('Dernière lecture trop ancienne pour la limite de 90 jours. Aucun changement de budget.');
  const result:Statement=await rpc(pair,'sync',{key:a.key,balanceMode:'available',metadata:true,from});
  if(result.key!==a.key||!result.balanceKind)throw Error('Relevé incompatible. Le service Alfred doit distinguer le solde disponible.');
  if(expanded&&result.metadataVersion!==1)throw Error('Le service Alfred doit être mis à jour pour les métadonnées.');
  const n=await commit(result);if(n===null)throw Error('Import non appliqué. Consulte le message en haut.');
  show(result);
  const first=result.entries.map(t=>t.date).sort()[0];
  note(n+' nouvelle(s) opération(s). Période demandée : '+from+' → '+result.asOf+'. '+(first?'Plus ancienne reçue : '+first+'.':'Aucune opération reçue.')+' La banque peut fournir moins d’historique.');
 };
 return <View style={{padding:15,backgroundColor:'#edf5ef',borderRadius:12,gap:5}}><Text accessibilityRole="header" style={{fontSize:20,fontWeight:'700'}}>Ma banque · lecture seule</Text>
 <Text>Enable Banking : solde disponible bancaire si fourni, sinon comptabilisé. Opérations confirmées en euros. Aucune opération de paiement. La banque s’ouvre dans ton navigateur.</Text>
 {!pair?<><Text>Adresse de TON service Alfred et clé d’appairage privée. Aucun compte Google requis. Ne saisis jamais ton mot de passe bancaire ici.</Text>
 <TextInput value={url} editable={!busy} autoCapitalize="none" autoCorrect={false} onChangeText={v=>setUrl(v.trim())} placeholder="https://alfred.nom.workers.dev" style={{borderWidth:1,padding:8}}/>
 <TextInput value={token} editable={!busy} autoCapitalize="none" autoCorrect={false} autoComplete="off" secureTextEntry onChangeText={v=>secret(v.trim())} placeholder="Clé privée d’appairage" style={{borderWidth:1,padding:8}}/>
 {button('Appairer ce téléphone',()=>run(async()=>{const p={origin:new URL(url).origin,token};await refresh(p);await savePair(p);pairing(p);secret('');note('Téléphone appairé.');}),!originOK(url)||!/^[-\w]{43}$/.test(token)||busy||locked)}</>:
 <>{act('Actualiser les comptes',async()=>{await refresh(pair,true);note('Liste des comptes actualisée.');})}
 {status==='none'&&act('Choisir ma banque',async()=>{const r=await rpc(pair,'banks');if(!Array.isArray(r.banks))throw Error('Catalogue indisponible.');setBanks(r.banks);})}
 {!!banks.length&&status==='none'&&<><TextInput placeholder="Rechercher une banque en France" value={query} onChangeText={search}/>{banks.filter(b=>b.toLowerCase().includes(query.toLowerCase())).slice(0,10).map(b=>act('Autoriser '+b,async()=>{const r=await rpc(pair,'begin',{bank:b});if(typeof r.url!=='string'||!/^https:\/\/(?:auth|tilisy)\.enablebanking\.com\/ais\/[^\s\\#]+$/.test(r.url))throw Error('Adresse du fournisseur inattendue.');await Linking.openURL(r.url);setBanks([]);note('Après la banque, reviens ici puis touche « Actualiser les comptes ».');}))}</>}
 {status==='active'&&<>
  <Text style={{fontWeight:'700'}}>Période à demander au premier import ou à la relecture</Text>
  <View style={{flexDirection:'row',gap:6}}>{([30,60,90] as const).map(d=><Pressable accessibilityRole="radio" accessibilityState={{checked:days===d}} key={d} disabled={busy||locked} onPress={()=>setDays(d)} style={{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',backgroundColor:days===d?'#cee8d8':'white',borderRadius:8}}><Text style={{fontWeight:days===d?'700':'400'}}>{d} jours</Text></Pressable>)}</View>
  <Text>La banque peut limiter la période disponible. Les actualisations habituelles reprennent le dernier relevé.</Text>
  {accts.map(a=><View key={a.key} style={{padding:10,gap:6,backgroundColor:'#e0eee6',borderRadius:10}}>
    <Text style={{fontWeight:'700'}}>{a.label}</Text>
    {act('Lire et importer',()=>fetchHistory(a,false))}
    {act('Relire '+days+' jours avec métadonnées',()=>fetchHistory(a,true))}
  </View>)}
 </>}
 {status==='expired'&&<Text>Le consentement a expiré. Révoque-le avant d’en démarrer un nouveau.</Text>}
 {button(advanced?'Masquer les réglages de connexion':'Réglages de connexion',()=>setAdvanced(!advanced),busy||locked)}
 {advanced&&<>{status!=='none'&&button('Révoquer la lecture bancaire',()=>Alert.alert('Retirer l’autorisation mobile ?','Le budget et les opérations importées resteront sur le téléphone.',[{text:'Annuler'},{text:'Révoquer',onPress:()=>run(async()=>{await rpc(pair,'revoke');await refresh(pair);show(null);note('Autorisation révoquée. Les données locales sont conservées.');})}]),busy||locked)}
 {button('Oublier l’appairage de ce téléphone',()=>Alert.alert('Oublier la clé locale ?','Cela ne révoque pas le consentement auprès de la banque.',[{text:'Annuler'},{text:'Oublier',onPress:()=>run(async()=>{await forget();pairing(null);mark('none');accounts([]);setBanks([]);show(null);note('Clé locale effacée.');})}]),busy||locked)}</>}
 {entries&&<><Text style={{fontWeight:'700'}}>{entries.balanceKind==='available'?'Solde disponible bancaire':'Solde comptabilisé'} : {(entries.balance/100).toFixed(2)} € au {entries.asOf}</Text><Text>Retrouve toutes les opérations dans l’onglet Opérations.</Text></>}</>}
 {!!msg&&<Text accessibilityLiveRegion="polite">{msg}</Text>}{busy&&<Text>En cours…</Text>}</View>;
}
