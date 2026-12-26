import React,{useEffect,useRef,useState} from 'react';
import {Alert,Linking,Pressable,Text,TextInput,View} from 'react-native';
import {savedPair,savePair,forget,rpc,type Pair,originOK} from './src/data/privateBank';
import {type LiveRepository,type Statement} from './src/data/liveBank';
type Acct={key:string;label:string;currency:string};
const button=(name:string,run:()=>void,disabled=false)=><Pressable key={name} accessibilityRole="button" disabled={disabled} onPress={run} style={{padding:11,opacity:disabled?.5:1}}><Text style={{fontWeight:'700',color:'#164e44'}}>{name}</Text></Pressable>;
export function LiveBankPanel({repo,commit,locked}:{repo:LiveRepository;commit:(s:Statement)=>Promise<number|null>;locked:boolean}){
 const [pair,pairing]=useState<Pair|null>(null),[url,setUrl]=useState(''),[token,secret]=useState(''),[busy,wait]=useState(false),latch=useRef(false);
 const [banks,setBanks]=useState<string[]>([]),[query,search]=useState(''),[accts,accounts]=useState<Acct[]>([]),[status,mark]=useState('none'),[msg,note]=useState(''),[entries,show]=useState<Statement|null>(null);
 useEffect(()=>{savedPair().then(x=>{if(x)pairing(x);}).catch(()=>note('Impossible de lire le coffre du téléphone.'));},[]);
 const run=(fn:()=>Promise<void>)=>{if(latch.current||locked)return;latch.current=true;wait(true);note('');void fn().catch(e=>note(e?.message||'Connexion indisponible.')).finally(()=>{latch.current=false;wait(false);});};
 const refresh=async(p:Pair,finish=false)=>{const r=await rpc(p,finish?'finish':'status');if(!['active','none','expired'].includes(r.status)||!Array.isArray(r.accounts))throw Error('Retour des comptes invalide.');mark(r.status);accounts(r.accounts);};
 const act=(label:string,fn:()=>Promise<void>)=>button(label,()=>run(fn),busy||locked);
 return <View style={{padding:15,backgroundColor:'#edf5ef',borderRadius:12,gap:5}}><Text accessibilityRole="header" style={{fontSize:20,fontWeight:'700'}}>Ma banque · lecture seule</Text>
 <Text>Enable Banking : solde disponible bancaire si fourni, sinon comptabilisé. Opérations confirmées en euros. Aucune opération de paiement. La banque s’ouvre dans ton navigateur.</Text>
 {!pair?<><Text>Adresse de TON service Alfred et clé d’appairage privée. Aucun compte Google requis. Ne saisis jamais ton mot de passe bancaire ici.</Text>
 <TextInput value={url} editable={!busy} autoCapitalize="none" autoCorrect={false} onChangeText={v=>setUrl(v.trim())} placeholder="https://alfred.nom.workers.dev" style={{borderWidth:1,padding:8}}/>
 <TextInput value={token} editable={!busy} autoCapitalize="none" autoCorrect={false} autoComplete="off" secureTextEntry onChangeText={v=>secret(v.trim())} placeholder="Clé privée d’appairage" style={{borderWidth:1,padding:8}}/>
 {button('Appairer ce téléphone',()=>run(async()=>{const p={origin:new URL(url).origin,token};await refresh(p);await savePair(p);pairing(p);secret('');note('Téléphone appairé.');}),!originOK(url)||!/^[-\w]{43}$/.test(token)||busy||locked)}</>:
 <>{act('Actualiser les comptes',async()=>{await refresh(pair,true);note('Liste des comptes actualisée.');})}
 {status==='none'&&act('Choisir ma banque',async()=>{const r=await rpc(pair,'banks');if(!Array.isArray(r.banks))throw Error('Catalogue indisponible.');setBanks(r.banks);})}
 {!!banks.length&&status==='none'&&<><TextInput placeholder="Rechercher une banque en France" value={query} onChangeText={search}/>{banks.filter(b=>b.toLowerCase().includes(query.toLowerCase())).slice(0,10).map(b=>act('Autoriser '+b,async()=>{const r=await rpc(pair,'begin',{bank:b});if(typeof r.url!=='string'||!/^https:\/\/(?:auth|tilisy)\.enablebanking\.com\/ais\/[^\s\\#]+$/.test(r.url))throw Error('Adresse du fournisseur inattendue.');await Linking.openURL(r.url);setBanks([]);note('Après la banque, reviens ici puis touche « Actualiser les comptes ».');}))}</>}
 {status==='active'&&accts.map(a=>act('Lire et importer : '+a.label,async()=>{const from=await repo.since(a.key);const s:Statement=await rpc(pair,'sync',{key:a.key,balanceMode:'available',...(from?{from}: {})});if(s.key!==a.key)throw Error('Relevé d’un autre compte refusé.');if(!s.balanceKind)throw Error('Le service Alfred doit être mis à jour pour distinguer le solde disponible.');const n=await commit(s);if(n===null)throw Error('Import non appliqué. Consulte le message sous les comptes.');show(s);note(n+' nouvelle(s) opération(s) confirmée(s). '+(s.balanceKind==='available'?'Solde disponible bancaire':'Solde comptabilisé')+' au '+s.asOf+'.');}))}
 {status==='expired'&&<Text>Le consentement a expiré. Révoque-le avant d’en démarrer un nouveau.</Text>}
 {status!=='none'&&button('Révoquer la lecture bancaire',()=>Alert.alert('Retirer l’autorisation mobile ?','Le budget et les opérations importées resteront sur le téléphone.',[{text:'Annuler'},{text:'Révoquer',onPress:()=>run(async()=>{await rpc(pair,'revoke');await refresh(pair);show(null);note('Autorisation révoquée. Les données locales sont conservées.');})}]),busy||locked)}
 {button('Oublier l’appairage de ce téléphone',()=>Alert.alert('Oublier la clé locale ?','Cela ne révoque pas le consentement auprès de la banque.',[{text:'Annuler'},{text:'Oublier',onPress:()=>run(async()=>{await forget();pairing(null);mark('none');accounts([]);setBanks([]);show(null);note('Clé locale effacée.');})}]),busy||locked)}
 {entries&&<><Text style={{fontWeight:'700'}}>{entries.balanceKind==='available'?'Solde disponible bancaire':'Solde comptabilisé'} : {(entries.balance/100).toFixed(2)} € au {entries.asOf}</Text>{entries.entries.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10).map(t=><Text key={t.id}>{t.date} · {t.label} · {(t.cents/100).toFixed(2)} €</Text>)}</>}</>}
 {!!msg&&<Text accessibilityLiveRegion="polite">{msg}</Text>}{busy&&<Text>En cours…</Text>}</View>;
}
