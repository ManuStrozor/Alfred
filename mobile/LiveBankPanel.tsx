import React,{useEffect,useRef,useState} from 'react';
import {Alert,Linking,Pressable,Text,TextInput,View} from 'react-native';
import Store from 'expo-sqlite/kv-store';
import {deploymentOK,login,rpc} from './src/data/liveGoogle';
import {type LiveRepository,type Statement} from './src/data/liveBank';
type Acct={key:string;label:string;currency:string};
const button=(name:string,run:()=>void,disabled=false)=><Pressable key={name} accessibilityRole="button" disabled={disabled} onPress={run} style={{padding:11,opacity:disabled?.5:1}}><Text style={{fontWeight:'700',color:'#164e44'}}>{name}</Text></Pressable>;
export function LiveBankPanel({repo,commit,locked}:{repo:LiveRepository;commit:(s:Statement)=>Promise<number|null>;locked:boolean}){
 const [id,setId]=useState(''),[signed,sign]=useState(false),[busy,wait]=useState(false),latch=useRef(false);
 const [banks,setBanks]=useState<string[]>([]),[query,search]=useState(''),[accts,accounts]=useState<Acct[]>([]),[status,mark]=useState('none'),[msg,note]=useState('');
 const [lease,setLease]=useState(false);
 const [entries,show]=useState<Statement|null>(null);
 useEffect(()=>{Store.getItem('eb.live.deployment').then(v=>{if(v&&deploymentOK(v))setId(v);}).catch(()=>{});},[]);
 const run=(fn:()=>Promise<void>)=>{if(latch.current||locked)return;latch.current=true;wait(true);note('');void fn().catch(e=>note(typeof e?.message==='string' && !e?.code ? e.message:'Connexion Google ou réseau indisponible.')).finally(()=>{latch.current=false;wait(false);});};
 const refresh=async()=>{const r=await rpc(id,'status');if(!['active','none','expired'].includes(r.status)||!Array.isArray(r.accounts))throw Error('Retour des comptes invalide.');mark(r.status);accounts(r.accounts);setLease(r.leaseReady===true);return r.status;};
 const act=(label:string,fn:()=>Promise<void>)=>button(label,()=>run(fn),busy||locked);
 return <View style={{padding:15,backgroundColor:'#edf5ef',borderRadius:12,gap:5}}><Text accessibilityRole="header" style={{fontSize:20,fontWeight:'700'}}>Ma banque · lecture seule</Text>
 <Text>Soldes comptabilisés et opérations en euros. Aucune opération de paiement. La connexion à la banque s’ouvre dans ton navigateur.</Text>
 {!signed?<><Text>Identifiant du déploiement « Exécutable d’API » de ton Alfred privé (pas l’URL Web).</Text>
 <TextInput value={id} editable={!busy} autoCapitalize="none" autoCorrect={false} onChangeText={v=>setId(v.trim())} placeholder="ID de déploiement Apps Script" style={{borderWidth:1,padding:8}}/>
 {button('Ouvrir avec mon compte Google',()=>run(async()=>{await login();await refresh();await Store.setItem('eb.live.deployment',id);sign(true);note('Service privé connecté.');}),!deploymentOK(id)||busy||locked)}</>:
 <>{act('Actualiser les comptes',async()=>{await refresh();note('Liste des comptes actualisée.');})}
 {!lease&&act('Autoriser la consultation privée',async()=>{const r=await rpc(id,'lease');if(r.editor){note('Dans ton éditeur Apps Script Alfred, exécute alfredAutoriserDepuisEditeur_, puis actualise les comptes.');return;}if(!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]{15,}\/exec\/alfred-lecture\?ticket=[\da-f-]{72}$/i.test(r.url))throw Error('Adresse de la passerelle invalide.');await Linking.openURL(r.url);note('Confirme dans la page privée, reviens ici puis touche « Actualiser les comptes ».');})}
 {lease&&status==='none'&&act('Choisir ma banque',async()=>{const r=await rpc(id,'banks');if(!Array.isArray(r.banks))throw Error('Catalogue indisponible.');setBanks(r.banks);})}
 {!!banks.length&&status==='none'&&<><TextInput placeholder="Rechercher une banque en France" value={query} onChangeText={search}/>{banks.filter(b=>b.toLowerCase().includes(query.toLowerCase())).slice(0,10).map(b=>act('Autoriser '+b,async()=>{const r=await rpc(id,'begin',{bank:b});if(typeof r.url!=='string'||!/^https:\/\/(?:auth|tilisy)\.enablebanking\.com\/ais\/[^\s\\#]+$/.test(r.url))throw Error('Adresse du fournisseur inattendue.');await Linking.openURL(r.url);setBanks([]);note('Après la banque, reviens ici puis touche « Actualiser les comptes ».');}))}</>}
 {lease&&status==='active'&&accts.map(a=>act('Lire et importer : '+a.label,async()=>{const from=await repo.since(a.key);const s:Statement=await rpc(id,'sync',{key:a.key,...(from?{from}: {})});if(s.key!==a.key)throw Error('Relevé d’un autre compte refusé.');const n=await commit(s);if(n===null)throw Error("Import non appliqué. Consulte le message sous les comptes.");show(s);note(n+' nouvelle(s) opération(s). Solde comptabilisé au '+s.asOf+'.');}))}
 {status==='expired'&&<Text>Le consentement a expiré. Révoque-le avant d’en démarrer un nouveau.</Text>}
 {status!=='none'&&button('Révoquer la lecture bancaire',()=>Alert.alert('Retirer l’autorisation mobile ?','Le budget et les opérations déjà importées resteront sur le téléphone.',[{text:'Annuler'},{text:'Révoquer',onPress:()=>run(async()=>{await rpc(id,'revoke');await refresh();show(null);note('Autorisation révoquée. Les données locales sont conservées.');})}]),busy||locked)}
 {entries&&<><Text style={{fontWeight:'700'}}>{entries.accountName} · {(entries.balance/100).toFixed(2)} € au {entries.asOf}</Text>{entries.entries.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10).map(t=><Text key={t.id}>{t.date} · {t.label} · {(t.cents/100).toFixed(2)} €</Text>)}</>}</>}
 {!!msg&&<Text accessibilityLiveRegion="polite">{msg}</Text>}{busy&&<Text>En cours…</Text>}</View>;
}
