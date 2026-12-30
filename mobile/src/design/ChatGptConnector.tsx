import React,{useEffect,useState} from 'react';
import {Linking,NativeModules,Platform} from 'react-native';
import type {LocalSnapshot} from '../data/localRefresh';
import {chatGptAccounts,chatGptProjection} from '../data/chatGptExport';
import {stableUi} from './uiProfile';
import {BottomSheet} from './AlertPanel';
import {Card,Button,Link,EmptyState} from './components';
import {Selector} from './Selectors';
import {Text,TextInput} from './nativeTheme';

export const ALFRED_CHATGPT_SITE='https://alfred-demo-budget-mcp.levelstrawberry4.chatgpt.site';
type ExportModule={save:(json:string)=>Promise<boolean>};
type DirectModule={status:()=>Promise<'absente'|'active'|'expirée'>;pair:(code:string)=>Promise<boolean>;publish:(json:string)=>Promise<number>;disconnect:()=>Promise<boolean>;forgetLocal:()=>Promise<boolean>};
const direct=Platform.OS==='android'?NativeModules.AlfredDirectPublish as DirectModule|undefined:undefined;
const native=Platform.OS==='android'?NativeModules.AlfredBudgetExport as ExportModule|undefined:undefined;
/** Explicit consent at the UI boundary; JSON is not cached, logged or sent
 * through a network. The Android document provider decides the destination. */
export async function saveChatGptDocument(snapshot:LocalSnapshot,accountId:string){
 if(!native)throw Error('Enregistrement de fichier indisponible sur cet appareil.');
 const payload=chatGptProjection(snapshot,accountId,new Date());
 return native.save(JSON.stringify(payload));
}
export async function publishChatGptSnapshot(snapshot:LocalSnapshot,accountId:string){
 if(!direct)throw Error('Publication directe indisponible sur cet appareil.');
 return direct.publish(JSON.stringify(chatGptProjection(snapshot,accountId,new Date())));
}
export function ChatGptConnector({snapshot,saving,exportAccount,publishAccount}:{snapshot:LocalSnapshot;saving:boolean;exportAccount:(id:string)=>Promise<boolean>;publishAccount:(id:string)=>Promise<number>}){
 const [selected,setSelected]=useState<string|null>(null),[confirm,setConfirm]=useState(false),[exporting,setExporting]=useState(false),[message,setMessage]=useState('');
 const [association,setAssociation]=useState<'absente'|'active'|'expirée'|'indisponible'>('indisponible'),[code,setCode]=useState(''),[pairSheet,setPairSheet]=useState(false),[disconnectSheet,setDisconnectSheet]=useState(false),[directBusy,setDirectBusy]=useState(false),[forgetSheet,setForgetSheet]=useState(false),[forgetAvailable,setForgetAvailable]=useState(false);
 const currentAssociation=async()=>{if(!direct){setAssociation('indisponible');return;}try{setAssociation(await direct.status());}catch{setAssociation('indisponible')}};
 useEffect(()=>{void currentAssociation()},[]);
 const masked=stableUi(snapshot.prefs).hideAmounts,accounts=chatGptAccounts(snapshot),available=accounts.some(a=>a.id===selected),locked=exporting||saving||directBusy;
 useEffect(()=>{if(selected&&!available){setSelected(null);setConfirm(false);setMessage('');}},[available,selected]);
 useEffect(()=>{if(masked)setConfirm(false)},[masked]);
 const save=async()=>{
  if(locked||masked||!selected||!available)return;
  setExporting(true);setConfirm(false);setMessage('');
  try{const saved=await exportAccount(selected);setMessage(saved?'Fichier enregistré. Ouvre le site privé pour l’importer et confirmer le partage.':'Export annulé. Aucune donnée envoyée.');}catch{setMessage('Export impossible. Vérifie le compte, actualise Alfred et recommence. Aucun envoi automatique.');}finally{setExporting(false);}
 };
 const pair=async()=>{
  if(locked||!direct||!code.trim())return;
  const transient=code.trim();setCode('');setDirectBusy(true);setPairSheet(false);setMessage('');
  try{await direct.pair(transient);await currentAssociation();setMessage('Alfred est associé. Tu peux publier un instantané. Efface le code du presse-papiers.');}catch{setMessage('Association impossible. Vérifie le code et son expiration sur le Site privé.');}finally{setDirectBusy(false);}
 };
 const publish=async()=>{
  if(locked||masked||!selected||!available||association!=='active')return;
  setDirectBusy(true);setMessage('');
  try{const expires=await publishAccount(selected);setMessage('Instantané chiffré publié. Lisible dans ChatGPT jusqu’au '+new Date(expires).toLocaleString('fr-FR',{timeZone:'Europe/Paris'})+' (Paris).');}
  catch(e){setMessage(e instanceof Error?e.message:'Publication impossible. Actualise Alfred et recommence.');}finally{setDirectBusy(false);}
 };
 const disconnect=async()=>{
  if(locked||!direct)return;setDisconnectSheet(false);setDirectBusy(true);setMessage('');
  try{const confirmed=await direct.disconnect();await currentAssociation();if(!confirmed){setMessage('Aucune association locale. Vérifie le Site privé.');return;}setForgetAvailable(false);setMessage('Association retirée. Le dernier instantané direct n’est plus consultable.');}
  catch{setForgetAvailable(true);setMessage('Révocation non confirmée. Retire l’association depuis le Site privé, puis oublie l’association locale si nécessaire.');}finally{setDirectBusy(false);}
 };
 const forget=async()=>{
  if(locked||!direct)return;setForgetSheet(false);setDirectBusy(true);
  try{await direct.forgetLocal();await currentAssociation();setForgetAvailable(false);setMessage('Association locale effacée. Cette action ne confirme pas la révocation distante : vérifie le Site privé.');}catch{setMessage('Effacement local impossible.');}finally{setDirectBusy(false);}
 };
 const website=()=>{setMessage('');void Linking.openURL(ALFRED_CHATGPT_SITE).catch(()=>setMessage('Impossible d’ouvrir le site privé.'));};
 return <>
 <Card title="Partager un résumé">
  <Text>Sélectionne un seul compte pour rendre son budget consultable dans ChatGPT. La publication est volontaire et en lecture seule.</Text>
  <Text>L’instantané contient uniquement le cycle, le disponible, les réserves, les dépenses du cycle, la répartition des règles, le rythme et le confort. Aucun nom de compte, identifiant, historique, libellé, salaire ou accès bancaire.</Text>
  {masked&&<Text accessibilityRole="alert">Désactive le masquage des montants dans Paramètres › Affichage avant de partager.</Text>}
  {accounts.length>0?<Selector label="Compte" placeholder="Choisir le compte" value={selected} set={id=>{setSelected(id);setMessage('')}} choices={accounts.map(a=>({value:a.id,label:a.name}))} disabled={locked||masked}/>:<EmptyState>Aucun compte éligible. Pour les comptes bancaires, une lecture du jour est nécessaire.</EmptyState>}
  <Button label="Publier sur ChatGPT" disabled={locked||masked||!available||association!=='active'} onPress={()=>{void publish()}}/>
  {association!=='active'&&<Text>Associe d’abord ton application au Site privé ci-dessous.</Text>}
  <Button label="Exporter un instantané JSON" secondary disabled={locked||masked||!available||!native} onPress={()=>setConfirm(true)}/>
  {message!==''&&<Text accessibilityLiveRegion="polite">{message}</Text>}
 </Card>
 <Card title="Association ChatGPT">
  <Text>État sur cet appareil : {association}. Une association permet de publier ensuite en un clic, sans fichier. Seuls des résumés chiffrés sont transmis au relais ; le plugin est en lecture seule.</Text>
  <Button label="Ouvrir Alfred privé · association" secondary onPress={website} disabled={locked}/>
  {association==='absente'&&<Button label="Saisir le code d’association" disabled={locked} onPress={()=>{setCode('');setPairSheet(true)}}/>}
  {(association==='active'||association==='expirée')&&<Button label="Retirer l’association" destructive disabled={locked} onPress={()=>setDisconnectSheet(true)}/>}
  {direct&&(forgetAvailable||association==='indisponible')&&<Button label="Oublier l’association locale" secondary disabled={locked} onPress={()=>setForgetSheet(true)}/>}
 </Card>
 <Card title="Importer manuellement">
  <Text>Ouvre Alfred privé, connecte-toi à ton compte ChatGPT et sélectionne le fichier alfred-budget.json. Vérifie l’aperçu puis confirme. L’instantané est consultable jusqu’à minuit (heure de Paris), au plus 24 h, ou jusqu’à sa suppression.</Text>
  <Button label="Ouvrir Alfred · import / suppression" secondary onPress={website} disabled={locked}/>
  <Text>Pour révoquer, supprime l’instantané sur le site. Supprime aussi le fichier exporté si tu n’en as plus besoin. Les réponses déjà données dans ChatGPT ne sont pas effacées.</Text>
 </Card>
 {pairSheet&&<BottomSheet title="Associer Alfred" close={()=>{setCode('');setPairSheet(false)}} dismissible={!locked}>
  <Text>Copie le code à usage unique depuis ton Site privé authentifié. Il sert à autoriser cet appareil et contient sa clé privée de chiffrement. Ne le partage pas.</Text>
  <TextInput accessibilityLabel="Code d’association" placeholder="Coller le code" value={code} onChangeText={setCode} secureTextEntry autoCorrect={false} autoComplete="off" importantForAutofill="no" autoCapitalize="none" maxLength={150} editable={!locked} style={{padding:14,minHeight:44,borderRadius:10,backgroundColor:'#101220'}}/>
  <Button label="Confirmer l’association" disabled={locked||!code.trim()} onPress={()=>{void pair()}}/>
 </BottomSheet>}
 {disconnectSheet&&<BottomSheet title="Retirer l’association" close={()=>setDisconnectSheet(false)} dismissible={!locked}>
  <Text>Le dernier instantané publié directement sera retiré. Tu pourras associer à nouveau Alfred avec un nouveau code.</Text>
  <Button label="Retirer l’association" destructive disabled={locked} onPress={()=>{void disconnect()}}/>
 </BottomSheet>}
 {forgetSheet&&<BottomSheet title="Oublier l’association locale" close={()=>setForgetSheet(false)} dismissible={!locked}>
  <Text>Cette action retire uniquement la clé et le jeton du téléphone. Retire d’abord l’association depuis ton Site privé pour révoquer l’accès distant.</Text>
  <Button label="Effacer uniquement sur le téléphone" destructive disabled={locked} onPress={()=>{void forget()}}/>
 </BottomSheet>}
 {confirm&&available&&!masked&&<BottomSheet title="Autoriser l’export" close={()=>setConfirm(false)} dismissible={!locked}>
  <Text>Le résumé contiendra les montants réels du compte sélectionné. Choisis un emplacement privé dans le sélecteur Android. Aucun envoi n’est effectué ici ; tu devras encore confirmer l’import sur Alfred privé.</Text>
  <Button label="Enregistrer le fichier JSON" disabled={locked} onPress={()=>{void save()}}/>
 </BottomSheet>}
 </>;
}
