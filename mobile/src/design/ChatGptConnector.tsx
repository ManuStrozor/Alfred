import React,{useEffect,useState} from 'react';
import {Linking,NativeModules,Platform} from 'react-native';
import type {LocalSnapshot} from '../data/localRefresh';
import {chatGptAccounts,chatGptProjection} from '../data/chatGptExport';
import {stableUi} from './uiProfile';
import {BottomSheet} from './AlertPanel';
import {Card,Button,Link,EmptyState} from './components';
import {Selector} from './Selectors';
import {Text} from './nativeTheme';

export const ALFRED_CHATGPT_SITE='https://alfred-demo-budget-mcp.levelstrawberry4.chatgpt.site';
type ExportModule={save:(json:string)=>Promise<boolean>};
const native=Platform.OS==='android'?NativeModules.AlfredBudgetExport as ExportModule|undefined:undefined;
/** Explicit consent at the UI boundary; JSON is not cached, logged or sent
 * through a network. The Android document provider decides the destination. */
export async function saveChatGptDocument(snapshot:LocalSnapshot,accountId:string){
 if(!native)throw Error('Enregistrement de fichier indisponible sur cet appareil.');
 const payload=chatGptProjection(snapshot,accountId,new Date());
 return native.save(JSON.stringify(payload));
}
export function ChatGptConnector({snapshot,saving,exportAccount}:{snapshot:LocalSnapshot;saving:boolean;exportAccount:(id:string)=>Promise<boolean>}){
 const [selected,setSelected]=useState<string|null>(null),[confirm,setConfirm]=useState(false),[exporting,setExporting]=useState(false),[message,setMessage]=useState('');
 const masked=stableUi(snapshot.prefs).hideAmounts,accounts=chatGptAccounts(snapshot),available=accounts.some(a=>a.id===selected),locked=exporting||saving;
 useEffect(()=>{if(selected&&!available){setSelected(null);setConfirm(false);setMessage('');}},[available,selected]);
 useEffect(()=>{if(masked)setConfirm(false)},[masked]);
 const save=async()=>{
  if(locked||masked||!selected||!available)return;
  setExporting(true);setConfirm(false);setMessage('');
  try{const saved=await exportAccount(selected);setMessage(saved?'Fichier enregistré. Ouvre le site privé pour l’importer et confirmer le partage.':'Export annulé. Aucune donnée envoyée.');}catch{setMessage('Export impossible. Vérifie le compte, actualise Alfred et recommence. Aucun envoi automatique.');}finally{setExporting(false);}
 };
 const website=()=>{setMessage('');void Linking.openURL(ALFRED_CHATGPT_SITE).catch(()=>setMessage('Impossible d’ouvrir le site privé.'));};
 return <>
 <Card title="Partager un résumé">
  <Text>Sélectionne un seul compte pour rendre son budget consultable dans ChatGPT. Le transfert est manuel et en lecture seule.</Text>
  <Text>Un fichier contient uniquement le cycle, le disponible, les réserves, les dépenses du cycle, la répartition des règles, le rythme et le confort. Aucun nom de compte, identifiant, historique, libellé, salaire ou accès bancaire.</Text>
  {masked&&<Text accessibilityRole="alert">Désactive le masquage des montants dans Paramètres › Affichage avant de partager.</Text>}
  {accounts.length>0?<Selector label="Compte" placeholder="Choisir le compte" value={selected} set={id=>{setSelected(id);setMessage('')}} choices={accounts.map(a=>({value:a.id,label:a.name}))} disabled={locked||masked}/>:<EmptyState>Aucun compte éligible. Pour les comptes bancaires, une lecture du jour est nécessaire.</EmptyState>}
  <Button label="Exporter un instantané JSON" disabled={locked||masked||!available||!native} onPress={()=>setConfirm(true)}/>
  {message!==''&&<Text accessibilityLiveRegion="polite">{message}</Text>}
 </Card>
 <Card title="Importer ou retirer l’accès">
  <Text>Ouvre Alfred Démo, connecte-toi à ton compte ChatGPT et sélectionne le fichier alfred-budget.json. Vérifie l’aperçu puis confirme. L’instantané est consultable jusqu’à minuit (heure de Paris), au plus 24 h, ou jusqu’à sa suppression.</Text>
  <Button label="Ouvrir Alfred Démo · import / suppression" secondary onPress={website} disabled={locked}/>
  <Text>Pour révoquer, supprime l’instantané sur le site. Supprime aussi le fichier exporté si tu n’en as plus besoin. Les réponses déjà données dans ChatGPT ne sont pas effacées.</Text>
 </Card>
 {confirm&&available&&!masked&&<BottomSheet title="Autoriser l’export" close={()=>setConfirm(false)} dismissible={!locked}>
  <Text>Le résumé contiendra les montants réels du compte sélectionné. Choisis un emplacement privé dans le sélecteur Android. Aucun envoi n’est effectué ici ; tu devras encore confirmer l’import sur Alfred Démo.</Text>
  <Button label="Enregistrer le fichier JSON" disabled={locked} onPress={()=>{void save()}}/>
 </BottomSheet>}
 </>;
}
