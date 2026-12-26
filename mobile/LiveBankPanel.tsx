import {historyStart,customHistoryValid,twoYearsBefore} from './src/design/operationList';
import React,{useEffect,useRef,useState} from 'react';
import {Alert,Linking} from 'react-native';
import {savedPair,savePair,forget,rpc,type Pair,originOK} from './src/data/privateBank';
import {type LiveRepository,type Statement,type HistoricalStatement} from './src/data/liveBank';
import {Text,TextInput,View,Pressable} from './src/design/nativeTheme';
type Acct={key:string;label:string;currency:string};
const button=(name:string,run:()=>void,disabled=false)=><Pressable key={name} accessibilityRole="button" disabled={disabled} onPress={run} style={{padding:12,minHeight:44,backgroundColor:'#2c2c42',borderRadius:8,opacity:disabled?.5:1}}><Text style={{fontWeight:'700',color:'#a5b4fc'}}>{name}</Text></Pressable>;
const parisToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date());
export function LiveBankPanel({repo,commit,commitHistory,locked}:{repo:LiveRepository;commit:(s:Statement)=>Promise<number|null>;commitHistory:(s:HistoricalStatement)=>Promise<number|null>;locked:boolean;hiddenReferences?:string[]}){
 const [pair,pairing]=useState<Pair|null>(null),[url,setUrl]=useState(''),[token,secret]=useState(''),[busy,wait]=useState(false),latch=useRef(false);
 const [banks,setBanks]=useState<string[]>([]),[query,search]=useState(''),[accts,accounts]=useState<Acct[]>([]),[status,mark]=useState('none'),[msg,note]=useState(''),[entries,show]=useState<Statement|null>(null),[days,setDays]=useState<30|60|90>(90),[advanced,setAdvanced]=useState(false),[institution,setInstitution]=useState(''),[custom,setCustom]=useState(false),[fromDate,setFromDate]=useState(()=>historyStart(parisToday(),90)),[toDate,setToDate]=useState(parisToday);
 useEffect(()=>{savedPair().then(x=>{if(x)pairing(x);}).catch(()=>note('Impossible de lire le coffre du téléphone.'));},[]);
 const run=(fn:()=>Promise<void>)=>{if(latch.current||locked)return;latch.current=true;wait(true);note('');void fn().catch(e=>note(e?.message||'Connexion indisponible.')).finally(()=>{latch.current=false;wait(false);});};
 const refresh=async(p:Pair,finish=false)=>{const r=await rpc(p,finish?'finish':'status');if(!['active','none','expired'].includes(r.status)||!Array.isArray(r.accounts))throw Error('Retour des comptes invalide.');mark(r.status);accounts(r.accounts);setInstitution(typeof r.institution==='string'?r.institution:'');};
 const act=(label:string,fn:()=>Promise<void>)=>button(label,()=>run(fn),busy||locked);
 const fetchCurrent=async(a:Acct)=>{
  if(!pair)return;
  const today=parisToday();
  const since=await repo.since(a.key), requested=historyStart(today,days);
  // New accounts use selected period. Existing normal sync retains continuity.
  const from=since??requested;
  if(from<historyStart(today,90))throw Error('Dernière lecture trop ancienne pour la limite de 90 jours. Aucun changement de budget.');
  const result:Statement=await rpc(pair,'sync',{key:a.key,balanceMode:'available',metadata:true,from});
  if(result.key!==a.key||!result.balanceKind)throw Error('Relevé incompatible. Le service Alfred doit distinguer le solde disponible.');
  const n=await commit(result);if(n===null)throw Error('Import non appliqué. Consulte le message en haut.');
  show(result);
  const first=result.entries.map(t=>t.date).sort()[0];
  note(n+' nouvelle(s) opération(s). Période demandée : '+from+' → '+result.asOf+'. '+(first?'Plus ancienne reçue : '+first+'.':'Aucune opération reçue.')+' La banque peut fournir moins d’historique.');
 };
 const fetchCustom=async(a:Acct)=>{
  if(!pair)return;
  const from=fromDate.trim(),to=toDate.trim(),today=parisToday();
  if(!customHistoryValid(from,to,today))throw Error('Dates invalides : format AAAA-MM-JJ, début avant fin, fin au plus tard aujourd’hui.');
  if(!await repo.since(a.key))throw Error('Synchronise d’abord ce compte avec « Lire et importer ».');
  const result:HistoricalStatement=await rpc(pair,'history',{key:a.key,from,to});
  if(result.historyOnly!==true||result.key!==a.key||result.from!==from||result.to!==to||result.metadataVersion!==1)throw Error('Historique incompatible : mets le service Alfred à jour. Aucun import.');
  const n=await commitHistory(result);if(n===null)throw Error('Import historique non appliqué. Consulte le message en haut.');
  const dates=result.entries.map(t=>t.date).sort();
  note(n+' nouvelle(s) opération(s) historique(s) visible(s). '+result.entries.length+' reçue(s) pour '+from+' → '+to+'. '+(dates.length?'Dates reçues : '+dates[0]+' → '+dates.at(-1)+'.':'Aucune opération reçue.')+' La banque peut fournir une période plus courte ; le solde et les pochettes actuelles restent inchangés.');
 };
 return <View style={{padding:15,backgroundColor:'#20202f',borderRadius:12,gap:5}}><Text accessibilityRole="header" style={{fontSize:20,fontWeight:'700'}}>Ma banque · lecture seule</Text>
 <Text>Enable Banking : solde disponible bancaire si fourni, sinon comptabilisé. Opérations confirmées en euros. Aucune opération de paiement. La banque s’ouvre dans ton navigateur.</Text>
 {!pair?<><Text>Adresse de TON service Alfred et clé d’appairage privée. Aucun compte Google requis. Ne saisis jamais ton mot de passe bancaire ici.</Text>
 <TextInput value={url} editable={!busy} autoCapitalize="none" autoCorrect={false} onChangeText={v=>setUrl(v.trim())} placeholder="https://alfred.nom.workers.dev" style={{borderWidth:1,padding:8}}/>
 <TextInput value={token} editable={!busy} autoCapitalize="none" autoCorrect={false} autoComplete="off" secureTextEntry onChangeText={v=>secret(v.trim())} placeholder="Clé privée d’appairage" style={{borderWidth:1,padding:8}}/>
 {button('Appairer ce téléphone',()=>run(async()=>{const p={origin:new URL(url).origin,token};await refresh(p);await savePair(p);pairing(p);secret('');note('Téléphone appairé.');}),!originOK(url)||!/^[-\w]{43}$/.test(token)||busy||locked)}</>:
 <>{act('Actualiser les comptes',async()=>{await refresh(pair,true);note('Liste des comptes actualisée.');})}
 {status==='none'&&act('Choisir ma banque',async()=>{const r=await rpc(pair,'banks');if(!Array.isArray(r.banks))throw Error('Catalogue indisponible.');setBanks(r.banks);})}
 {!!banks.length&&status==='none'&&<><TextInput placeholder="Rechercher une banque en France" value={query} onChangeText={search}/>{banks.filter(b=>b.toLowerCase().includes(query.toLowerCase())).slice(0,10).map(b=>act('Autoriser '+b,async()=>{const r=await rpc(pair,'begin',{bank:b});if(typeof r.url!=='string'||!/^https:\/\/(?:auth|tilisy)\.enablebanking\.com\/ais\/[^\s\\#]+$/.test(r.url))throw Error('Adresse du fournisseur inattendue.');await Linking.openURL(r.url);setBanks([]);note('Après la banque, reviens ici puis touche « Actualiser les comptes ».');}))}</>}
 {status==='active'&&<>
  <Text style={{fontWeight:'700'}}>Période du premier import courant</Text>
  <View style={{flexDirection:'row',gap:6}}>{([30,60,90] as const).map(d=><Pressable accessibilityRole="radio" accessibilityState={{checked:days===d}} key={d} disabled={busy||locked} onPress={()=>setDays(d)} style={{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',backgroundColor:days===d?'#363655':'#2c2c42',borderRadius:8}}><Text style={{fontWeight:days===d?'700':'400'}}>{d} jours</Text></Pressable>)}</View>
  <Text>La banque peut limiter la période disponible. Les actualisations habituelles reprennent le dernier relevé.</Text>
  {button(custom?'Masquer l’import personnalisé':'Importer une période personnalisée',()=>setCustom(!custom),busy||locked)}
  {custom&&<View style={{backgroundColor:'#2c2c42',padding:12,borderRadius:10,gap:8}}>
    <Text style={{fontWeight:'700'}}>Historique personnalisé · dates incluses</Text>
    <Text>Lecture seule, sans actualiser le solde ni les budgets. Les dates ne sont pas limitées à 90 jours, mais la banque peut refuser une période ou ne fournir qu’une partie.</Text>
    <View style={{flexDirection:'row',gap:6}}>{button('90 derniers jours',()=>{setFromDate(historyStart(parisToday(),90));setToDate(parisToday())},busy||locked)}{button('2 dernières années',()=>{setFromDate(twoYearsBefore(parisToday()));setToDate(parisToday())},busy||locked)}</View>
    <Text>Date de début (AAAA-MM-JJ)</Text><TextInput accessibilityLabel="Date de début" placeholder="AAAA-MM-JJ" autoCapitalize="none" autoCorrect={false} value={fromDate} onChangeText={setFromDate} editable={!busy&&!locked} style={{borderWidth:1,borderColor:'#64647d',padding:10,borderRadius:8}}/>
    <Text>Date de fin (AAAA-MM-JJ)</Text><TextInput accessibilityLabel="Date de fin" placeholder="AAAA-MM-JJ" autoCapitalize="none" autoCorrect={false} value={toDate} onChangeText={setToDate} editable={!busy&&!locked} style={{borderWidth:1,borderColor:'#64647d',padding:10,borderRadius:8}}/>
    {!customHistoryValid(fromDate.trim(),toDate.trim(),parisToday())&&<Text style={{color:'#ffe1a0'}}>Vérifie les dates : début ≤ fin ≤ aujourd’hui.</Text>}
    {institution.trim().toLowerCase()==='revolut'&&fromDate.trim()<historyStart(parisToday(),90)&&<Text style={{color:'#ffe1a0'}}>Revolut : l’accès aux opérations de plus de 90 jours est possible seulement pendant les 5 minutes suivant l’autorisation. Révoque et reconnecte si nécessaire, puis importe immédiatement.</Text>}
    <Text>Maximum 3 000 opérations ou 35 pages par lecture. Si la banque refuse ou si la lecture est incomplète, aucune donnée partielle n’est ajoutée. Choisis alors un intervalle plus court.</Text>
  </View>}
  {accts.map(a=><View key={a.key} style={{padding:10,gap:6,backgroundColor:'#363655',borderRadius:10}}>
    <Text style={{fontWeight:'700'}}>{a.label}</Text>
    {act('Lire et importer',()=>fetchCurrent(a))}
    {custom&&button('Importer la période personnalisée',()=>run(()=>fetchCustom(a)),busy||locked||!customHistoryValid(fromDate.trim(),toDate.trim(),parisToday()))}
  </View>)}
 </>}
 {status==='expired'&&<Text>Le consentement a expiré. Révoque-le avant d’en démarrer un nouveau.</Text>}
 {button(advanced?'Masquer les réglages de connexion':'Réglages de connexion',()=>setAdvanced(!advanced),busy||locked)}
 {advanced&&<>{status!=='none'&&button('Révoquer la lecture bancaire',()=>Alert.alert('Retirer l’autorisation mobile ?','Le budget et les opérations importées resteront sur le téléphone.',[{text:'Annuler'},{text:'Révoquer',onPress:()=>run(async()=>{await rpc(pair,'revoke');await refresh(pair);show(null);note('Autorisation révoquée. Les données locales sont conservées.');})}]),busy||locked)}
 {button('Oublier l’appairage de ce téléphone',()=>Alert.alert('Oublier la clé locale ?','Cela ne révoque pas le consentement auprès de la banque.',[{text:'Annuler'},{text:'Oublier',onPress:()=>run(async()=>{await forget();pairing(null);mark('none');accounts([]);setBanks([]);show(null);note('Clé locale effacée.');})}]),busy||locked)}</>}
 {entries&&<><Text style={{fontWeight:'700'}}>{entries.balanceKind==='available'?'Solde disponible bancaire':'Solde comptabilisé'} : {(entries.balance/100).toFixed(2)} € au {entries.asOf}</Text><Text>Retrouve toutes les opérations dans l’onglet Opérations.</Text></>}</>}
 {!!msg&&<Text accessibilityLiveRegion="polite">{msg}</Text>}{busy&&<Text>En cours…</Text>}</View>;
}
