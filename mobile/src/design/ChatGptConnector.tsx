import React,{useEffect,useState} from 'react';
import {Linking,NativeModules,Platform} from 'react-native';
import {parisBudgetDay,type LocalSnapshot} from '../data/localRefresh';
import {chatGptAccounts,chatGptProjection} from '../data/chatGptExport';
import {richSnapshot,defaultRichScope,previewChange,type RichScope,type RequestedChange} from '../data/chatGptRich';
import {stableUi} from './uiProfile';
import {BottomSheet} from './AlertPanel';
import {Card,Button,Link,EmptyState} from './components';
import {Selector} from './Selectors';
import {Text,TextInput} from './nativeTheme';

export const ALFRED_CHATGPT_SITE='https://alfred-demo-budget-mcp.levelstrawberry4.chatgpt.site';
type ExportModule={save:(json:string)=>Promise<boolean>};
type DirectModule={status:()=>Promise<'absente'|'active'|'expirée'>;pair:(code:string)=>Promise<boolean>;publish:(json:string)=>Promise<number>;disconnect:()=>Promise<boolean>;forgetLocal:()=>Promise<boolean>;publishRich:(json:string,proof:string)=>Promise<number>;readCommand:()=>Promise<string|null>;validateCommand:(id:string,generation:number,json:string,proof:string,commit:boolean)=>Promise<boolean>;commandReceipt:(id:string,status:'applied'|'rejected'|'conflict')=>Promise<string>};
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
export async function publishChatGptRich(snapshot:LocalSnapshot,scope:RichScope){
 if(!direct)throw Error('Publication directe indisponible.');
 const p=richSnapshot(snapshot,scope,new Date());return direct.publishRich(p.json,p.proof);
}
export async function validateChatGptCommand(snapshot:LocalSnapshot,scope:RichScope,cmd:RequestedChange,commit=false){
 if(!direct)throw Error('Connexion indisponible.');
 const p=richSnapshot(snapshot,scope,new Date(cmd.base));const action=previewChange(p,cmd);
 if(!await direct.validateCommand(cmd.id,cmd.base,p.json,p.proof,commit)||snapshot.day!==parisBudgetDay()||cmd.expires<=Date.now())throw Error('Les données ont changé ou la demande n’est plus valide. Republie ton budget.');
 return action;
}
export function ChatGptConnector({snapshot,saving,exportAccount,publishAccount,publishRich,applyChange}:{snapshot:LocalSnapshot;saving:boolean;exportAccount:(id:string)=>Promise<boolean>;publishAccount:(id:string)=>Promise<number>;publishRich:(scope:RichScope)=>Promise<number>;applyChange:(scope:RichScope,cmd:RequestedChange)=>Promise<boolean>}){
 const [scope,setScope]=useState<RichScope>(defaultRichScope),[richReview,setRichReview]=useState<{accounts:number;pockets:number;operations:number;total:number;cycles:number;moves:number;moveTotal:number}|null>(null),[candidate,setCandidate]=useState<{scope:RichScope;command:RequestedChange;title:string;before:string;after:string}|null>(null);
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
 const reviewRich=()=>{try{const p=richSnapshot(snapshot,scope,new Date()).payload;setRichReview({accounts:p.comptes.length,pockets:p.pochettes.length,operations:p.operations.length,total:p.historique.total,cycles:p.cycles.length,moves:p.deplacements.length,moveTotal:p.historique.deplacements_total});setMessage('');}catch(e){setMessage(e instanceof Error?e.message:'Instantané indisponible.')}};
 const sendRich=async()=>{
  if(locked||masked||association!=='active')return;setRichReview(null);setDirectBusy(true);setMessage('');
  try{const expires=await publishRich(scope);setMessage('Instantané complet publié. Accessible jusqu’à son remplacement, révocation ou expiration de l’association le '+new Date(expires).toLocaleDateString('fr-FR')+'.');}
  catch(e){setMessage(e instanceof Error?e.message:'Publication impossible.');}finally{setDirectBusy(false);}
 };
 const readCommands=async()=>{
  if(!direct||locked||masked||association!=='active')return;setDirectBusy(true);setMessage('');
  try{const raw=await direct.readCommand();if(!raw){setMessage('Aucune demande en attente.');return;}const pending=JSON.parse(raw) as {scope:RichScope;command:RequestedChange};
   const p=await validateChatGptCommand(snapshot,pending.scope,pending.command);setCandidate({...pending,title:p.title,before:p.before,after:p.after});
  }catch(e){setMessage(e instanceof Error?e.message:'Demande indisponible.');}finally{setDirectBusy(false);}
 };
 const decide=async(approve:boolean)=>{
  if(!direct||!candidate||locked||masked)return;const c=candidate;setCandidate(null);setDirectBusy(true);setMessage('');
  try{
   const ok=approve?await applyChange(c.scope,c.command):false;
   const receipt=JSON.parse(await direct.commandReceipt(c.command.id,approve?(ok?'applied':'conflict'):'rejected')) as {status:string;sent:boolean};
   const result=receipt.status==='unknown'?'Résultat local incertain. Vérifie Alfred avant de republier.':receipt.status==='applied'?'Modification enregistrée localement. Republie si tu veux actualiser ChatGPT.':receipt.status==='rejected'?'Demande refusée.':'Modification non appliquée. Vérifie le budget puis republie.';
   setMessage(result+(receipt.sent?'':' Accusé de réception distant non confirmé ; vérifie les demandes pour le renvoyer.'));
  }catch(e){setMessage(e instanceof Error?e.message:'Impossible de traiter la demande.');}finally{setDirectBusy(false);}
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
 <Card title="Partager avec ChatGPT">
  <Text>Tous les comptes EUR visibles sont inclus (hors doublons d’épargne). Le partage est volontaire, chiffré et reste disponible jusqu’à remplacement, révocation ou fin de l’association. Les soldes non vérifiés sont signalés, jamais inventés.</Text>
  <Selector label="Historique des opérations" value={scope.historique} set={v=>setScope(x=>({...x,historique:v}))} choices={[0,30,90,365].map(v=>({value:v as RichScope['historique'],label:v===0?'Aucun historique':v+' jours'}))} disabled={locked||masked}/>
  <Selector label="Libellés et noms" value={scope.libelles?'yes':'no'} set={v=>setScope(x=>({...x,libelles:v==='yes'}))} choices={[{value:'no',label:'Masquer (recommandé)'},{value:'yes',label:'Autoriser les textes abrégés'}]} disabled={locked||masked}/>
  <Selector label="Comptes d’épargne" value={scope.epargne?'yes':'no'} set={v=>setScope(x=>({...x,epargne:v==='yes'}))} choices={[{value:'yes',label:'Inclure'},{value:'no',label:'Exclure'}]} disabled={locked||masked}/>
  <Button label="Vérifier et publier" disabled={locked||masked||association!=='active'} onPress={reviewRich}/>
  <Button label="Vérifier les demandes ChatGPT" secondary disabled={locked||masked||association!=='active'} onPress={()=>{void readCommands()}}/>
  <Text>Une modification proposée reste sans effet tant que tu ne l’acceptes pas ici. Aucun transfert ni paiement possible.</Text>
 </Card>
 <Card title="Résumé individuel · compatibilité">
  <Text>Sélectionne un seul compte pour rendre son budget consultable dans ChatGPT. La publication est volontaire et en lecture seule.</Text>
  <Text>L’instantané contient uniquement le cycle, le disponible, les réserves, les dépenses du cycle, la répartition des règles, le rythme et le confort. Aucun nom de compte, identifiant, historique, libellé, salaire ou accès bancaire.</Text>
  {masked&&<Text accessibilityRole="alert">Désactive le masquage des montants dans Paramètres › Affichage avant de partager.</Text>}
  {accounts.length>0?<Selector label="Compte" placeholder="Choisir le compte" value={selected} set={id=>{setSelected(id);setMessage('')}} choices={accounts.map(a=>({value:a.id,label:a.name}))} disabled={locked||masked}/>:<EmptyState>Aucun compte éligible. Pour les comptes bancaires, une lecture du jour est nécessaire.</EmptyState>}
  <Button label="Publier un résumé limité (24 h)" disabled={locked||masked||!available||association!=='active'} onPress={()=>{void publish()}}/>
  {association!=='active'&&<Text>Associe d’abord ton application au Site privé ci-dessous.</Text>}
  <Button label="Exporter un instantané JSON" secondary disabled={locked||masked||!available||!native} onPress={()=>setConfirm(true)}/>
  {message!==''&&<Text accessibilityLiveRegion="polite">{message}</Text>}
 </Card>
 <Card title="Association ChatGPT">
  <Text>État sur cet appareil : {association}. Une association permet de publier ensuite en un clic, sans fichier. Le relais ne voit que des données chiffrées. Toute demande de modification attend ta validation sur le téléphone.</Text>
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
 {richReview&&!masked&&<BottomSheet title="Autoriser le partage complet" close={()=>setRichReview(null)} dismissible={!locked}>
  <Text>Comptes et soldes, pochettes, objectifs, catégories, règles, paie, prévisions et synthèses. Historique : {scope.historique} jours, au maximum 250 opérations les plus récentes. {scope.libelles?'Noms/libellés abrégés inclus.':'Noms/libellés masqués.'} {scope.epargne?'Épargne incluse.':'Épargne exclue.'}</Text>
  <Text>{richReview.accounts} compte(s), {richReview.pockets} pochette(s), {richReview.operations}/{richReview.total} opération(s), {richReview.cycles} synthèse(s), {richReview.moves}/{richReview.moveTotal} transfert(s) local(aux). {richReview.operations<richReview.total?"Seules les opérations les plus récentes seront publiées.":""}</Text>
  <Text>Les données resteront consultables après minuit avec leur date et ancienneté, jusqu’à leur remplacement, révocation ou expiration de l’association.</Text>
  <Button label="Publier sur ChatGPT" disabled={locked} onPress={()=>{void sendRich()}}/>
 </BottomSheet>}
 {candidate&&!masked&&<BottomSheet title={candidate.title} close={()=>setCandidate(null)} dismissible={!locked}>
  <Text>Avant : {candidate.before}</Text><Text>Après : {candidate.after}</Text>
  <Text>La demande expire après quinze minutes. Toute différence depuis la publication entraîne un refus, et le budget sera recalculé localement.</Text>
  <Button label="Appliquer cette modification" disabled={locked} onPress={()=>{void decide(true)}}/>
  <Button label="Refuser" destructive disabled={locked} onPress={()=>{void decide(false)}}/>
 </BottomSheet>}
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
