import React,{useEffect,useRef,useState} from 'react';
import {Linking,NativeModules,Platform} from 'react-native';
import {parisBudgetDay,type LocalSnapshot} from '../data/localRefresh';
import {chatGptProjection} from '../data/chatGptExport';
import {richSnapshot,defaultRichScope,previewChange,type RichScope,type RequestedChange} from '../data/chatGptRich';
import {stableUi} from './uiProfile';
import {BottomSheet} from './AlertPanel';
import {Card,Button,Link} from './components';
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
type Association='lecture'|'absente'|'active'|'expirée'|'indisponible';
type Panel='scope'|'pair'|'disconnect'|'forget';
type Review={scope:RichScope;accounts:number;pockets:number;operations:number;total:number;cycles:number;moves:number;moveTotal:number};
type ConnectorProps={snapshot:LocalSnapshot;saving:boolean;exportAccount:(id:string)=>Promise<boolean>;publishAccount:(id:string)=>Promise<number>;publishRich:(scope:RichScope)=>Promise<number>;applyChange:(scope:RichScope,cmd:RequestedChange)=>Promise<boolean>};
const associationLabel:Record<Association,string>={lecture:'Vérification de la connexion…',absente:'Non connecté',active:'Connecté',expirée:'Association expirée',indisponible:'Connexion indisponible'};

export function ChatGptConnector({snapshot,saving,publishRich,applyChange}:ConnectorProps){
 const [scope,setScope]=useState<RichScope>(defaultRichScope),[richReview,setRichReview]=useState<Review|null>(null),[candidate,setCandidate]=useState<{scope:RichScope;command:RequestedChange;title:string;before:string;after:string}|null>(null);
 const [association,setAssociation]=useState<Association>('lecture'),[code,setCode]=useState(''),[panel,setPanel]=useState<Panel|null>(null),[directBusy,setDirectBusy]=useState(false),[forgetAvailable,setForgetAvailable]=useState(false),[message,setMessage]=useState('');
 const inFlight=useRef(false);
 const masked=stableUi(snapshot.prefs).hideAmounts,locked=saving||directBusy||association==='lecture';
 const guard=useRef({saving,masked,association});guard.current={saving,masked,association};
 const currentAssociation=async()=>{if(!direct){setAssociation('indisponible');return;}try{setAssociation(await direct.status());}catch{setAssociation('indisponible')}};
 useEffect(()=>{void currentAssociation()},[]);
 useEffect(()=>{if(masked){setRichReview(null);setCandidate(null);if(panel==='scope')setPanel(null);}},[masked,panel]);
 const start=(privateData=false,requireActive=false)=>{
  const g=guard.current;
  if(inFlight.current||g.saving||g.association==='lecture'||privateData&&g.masked||requireActive&&g.association!=='active')return false;
  inFlight.current=true;setDirectBusy(true);setMessage('');return true;
 };
 const finish=()=>{inFlight.current=false;setDirectBusy(false)};
 const retryStatus=async()=>{if(!start())return;try{await currentAssociation()}finally{finish()}};
 const openPair=()=>{if(locked||association!=='absente')return;setCode('');setPanel('pair');setMessage('')};
 const pair=async()=>{
  if(!direct||!code.trim()||guard.current.association!=='absente'||!start())return;
  const transient=code.trim();setCode('');setPanel(null);
  try{await direct.pair(transient);await currentAssociation();setMessage('Alfred est associé. Aucun partage effectué. Efface le code du presse-papiers.');}
  catch{await currentAssociation();setMessage('Association impossible. Vérifie le code et son expiration sur le Site privé.');}
  finally{finish()}
 };
 const reviewRich=()=>{
  if(locked||masked||association!=='active'||inFlight.current)return;
  try{const p=richSnapshot(snapshot,scope,new Date()).payload;setRichReview({scope:{...scope},accounts:p.comptes.length,pockets:p.pochettes.length,operations:p.operations.length,total:p.historique.total,cycles:p.cycles.length,moves:p.deplacements.length,moveTotal:p.historique.deplacements_total});setMessage('');}
  catch(e){setMessage(e instanceof Error?e.message:'Instantané indisponible.')}
 };
 const sendRich=async()=>{
  if(!richReview||!start(true,true))return;
  const approvedScope=richReview.scope;setRichReview(null);
  try{const expires=await publishRich(approvedScope);setMessage('Données partagées actualisées. Elles restent consultables jusqu’à leur remplacement, révocation ou expiration de l’association'+(Number.isFinite(expires)&&expires>Date.now()?' le '+new Date(expires).toLocaleDateString('fr-FR',{timeZone:'Europe/Paris'}):'')+'.');}
  catch(e){await currentAssociation();setMessage(e instanceof Error?e.message:'Publication impossible.')}
  finally{finish()}
 };
 const readCommands=async()=>{
  if(!direct||!start(true,true))return;
  try{const raw=await direct.readCommand();if(!raw){setMessage('Aucune demande en attente.');return;}
   const pending=JSON.parse(raw) as {scope:RichScope;command:RequestedChange};
   const p=await validateChatGptCommand(snapshot,pending.scope,pending.command);
   if(!guard.current.masked)setCandidate({...pending,title:p.title,before:p.before,after:p.after});
  }catch(e){await currentAssociation();setMessage(e instanceof Error?e.message:'Demande indisponible.')}
  finally{finish()}
 };
 const decide=async(approve:boolean)=>{
  if(!direct||!candidate||!start(true,true))return;
  const c=candidate;setCandidate(null);
  try{
   const ok=approve?await applyChange(c.scope,c.command):false;
   const receipt=JSON.parse(await direct.commandReceipt(c.command.id,approve?(ok?'applied':'conflict'):'rejected')) as {status:string;sent:boolean};
   const result=receipt.status==='unknown'?'Résultat local incertain. Vérifie Alfred avant de republier.':receipt.status==='applied'?'Modification enregistrée localement. Actualise les données partagées si tu veux les transmettre à ChatGPT.':receipt.status==='rejected'?'Demande refusée.':'Modification non appliquée. Vérifie le budget puis republie.';
   setMessage(result+(receipt.sent?'':' Accusé de réception distant non confirmé ; vérifie les demandes pour le renvoyer.'));
  }catch(e){setMessage(e instanceof Error?e.message:'Impossible de traiter la demande.')}
  finally{finish()}
 };
 const disconnect=async()=>{
  if(!direct||!start())return;setPanel(null);
  try{const confirmed=await direct.disconnect();await currentAssociation();if(!confirmed){setMessage('Aucune association locale. Vérifie le Site privé.');return;}setForgetAvailable(false);setMessage('Association retirée. Le dernier instantané direct n’est plus consultable.');}
  catch{setForgetAvailable(true);await currentAssociation();setMessage('Révocation non confirmée. Retire l’association depuis le Site privé, puis oublie l’association locale si nécessaire.');}
  finally{finish()}
 };
 const forget=async()=>{
  if(!direct||!start())return;setPanel(null);
  try{await direct.forgetLocal();await currentAssociation();setForgetAvailable(false);setMessage('Association locale effacée. Cette action ne confirme pas la révocation distante : vérifie le Site privé.');}
  catch{setMessage('Effacement local impossible.')}
  finally{finish()}
 };
 const website=()=>{void Linking.openURL(ALFRED_CHATGPT_SITE).catch(()=>setMessage('Impossible d’ouvrir le site privé.'));};
 const closePanel=()=>{setCode('');setPanel(null)};
 return <>
 <Card>
  <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={{textAlign:'center',fontSize:21,fontWeight:'700'}}>{associationLabel[association]}</Text>
  {association==='active'?<>
   <Text>Les données partagées ne changent que lorsque tu les actualises volontairement. Toute demande de modification attend ta validation sur cet appareil.</Text>
   {masked&&<Text accessibilityRole="alert">Désactive le masquage des montants dans Paramètres › Affichage avant de partager ou de valider une demande.</Text>}
   <Button label="Actualiser les données partagées" disabled={locked||masked} onPress={reviewRich}/>
   <Button label="Demandes à valider" secondary disabled={locked||masked} onPress={()=>{void readCommands()}}/>
   <Link label="Paramètres du partage" disabled={locked||masked} run={()=>setPanel('scope')}/>
   <Link label="Déconnecter" disabled={locked} run={()=>setPanel('disconnect')}/>
  </>:association==='absente'?<>
   <Text>Associe Alfred à ton Site privé ChatGPT. Aucune donnée n’est partagée automatiquement.</Text>
   <Button label="Associer Alfred" disabled={locked} onPress={openPair}/>
  </>:association==='expirée'?<>
   <Text>Retire l’ancienne association avant d’en créer une nouvelle. Le partage et les demandes ne sont plus disponibles.</Text>
   <Button label="Retirer l’association expirée" disabled={locked} onPress={()=>setPanel('disconnect')}/>
  </>:association==='indisponible'?<>
   <Text>Impossible de vérifier l’association sur cet appareil. Actualisation et demandes indisponibles.</Text>
   {direct&&<Button label="Réessayer" disabled={locked} onPress={()=>{void retryStatus()}}/>}
   <Link label="Ouvrir Alfred privé" disabled={locked} run={website}/>
  </>:null}
  {direct&&(forgetAvailable||association==='indisponible')&&<Link label="Oublier l’association locale" disabled={locked} run={()=>setPanel('forget')}/>}
  {directBusy&&<Text accessibilityLiveRegion="polite">Traitement en cours…</Text>}
  {message!==''&&<Text accessibilityLiveRegion="polite">{message}</Text>}
 </Card>
 {panel==='scope'&&!masked&&<BottomSheet title="Paramètres du partage" close={closePanel} dismissible={!locked}>
  <Text>Ces choix s’appliquent à la prochaine publication volontaire. Les données déjà publiées ne sont pas modifiées.</Text>
  <Selector label="Historique des opérations" value={scope.historique} set={v=>setScope(x=>({...x,historique:v}))} choices={[0,30,90,365].map(v=>({value:v as RichScope['historique'],label:v===0?'Aucun historique':v+' jours'}))} disabled={locked||masked}/>
  <Selector label="Libellés et noms" value={scope.libelles?'yes':'no'} set={v=>setScope(x=>({...x,libelles:v==='yes'}))} choices={[{value:'no',label:'Masquer (recommandé)'},{value:'yes',label:'Autoriser les textes abrégés'}]} disabled={locked||masked}/>
  <Selector label="Comptes d’épargne" value={scope.epargne?'yes':'no'} set={v=>setScope(x=>({...x,epargne:v==='yes'}))} choices={[{value:'yes',label:'Inclure'},{value:'no',label:'Exclure'}]} disabled={locked||masked}/>
  <Button label="Terminer" disabled={locked} onPress={closePanel}/>
  <Link label="Ouvrir Alfred privé" disabled={locked} run={website}/>
 </BottomSheet>}
 {richReview&&!masked&&<BottomSheet title="Autoriser le partage" close={()=>setRichReview(null)} dismissible={!locked}>
  <Text>Comptes EUR visibles et soldes, pochettes, objectifs, catégories, règles, paie, prévisions et synthèses. Les soldes non vérifiés sont signalés. Aucun accès bancaire, transfert ou paiement.</Text>
  <Text>Historique : {richReview.scope.historique} jours, au maximum 250 opérations les plus récentes. {richReview.scope.libelles?'Noms/libellés abrégés inclus.':'Noms/libellés masqués.'} {richReview.scope.epargne?'Épargne incluse.':'Épargne exclue.'}</Text>
  <Text>{richReview.accounts} compte(s), {richReview.pockets} pochette(s), {richReview.operations}/{richReview.total} opération(s), {richReview.cycles} synthèse(s), {richReview.moves}/{richReview.moveTotal} transfert(s) local(aux). {richReview.operations<richReview.total?'Seules les opérations les plus récentes seront publiées.':''}</Text>
  <Text>Alfred actualise ces données au moment de publier. Elles resteront consultables après minuit avec leur date et ancienneté, jusqu’à leur remplacement, révocation ou expiration de l’association.</Text>
  <Button label="Publier sur ChatGPT" disabled={locked||masked||association!=='active'} onPress={()=>{void sendRich()}}/>
 </BottomSheet>}
 {candidate&&!masked&&<BottomSheet title={candidate.title} close={()=>setCandidate(null)} dismissible={!locked}>
  <Text>Avant : {candidate.before}</Text><Text>Après : {candidate.after}</Text>
  <Text>La demande expire après quinze minutes. Toute différence depuis la publication entraîne un refus, et le budget sera recalculé localement.</Text>
  <Button label="Appliquer cette modification" disabled={locked||masked||association!=='active'} onPress={()=>{void decide(true)}}/>
  <Button label="Refuser" destructive disabled={locked||masked||association!=='active'} onPress={()=>{void decide(false)}}/>
 </BottomSheet>}
 {panel==='pair'&&<BottomSheet title="Associer Alfred" close={closePanel} dismissible={!locked}>
  <Text>Ouvre ton Site privé authentifié, puis copie le code d’association à usage unique. Il autorise uniquement cet appareil et contient sa clé privée de chiffrement. Ne le partage pas.</Text>
  <Button label="Ouvrir Alfred privé" secondary onPress={website} disabled={locked}/>
  <TextInput accessibilityLabel="Code d’association" placeholder="Coller le code" value={code} onChangeText={setCode} secureTextEntry autoCorrect={false} autoComplete="off" importantForAutofill="no" autoCapitalize="none" maxLength={150} editable={!locked} style={{padding:14,minHeight:44,borderRadius:10,backgroundColor:'#101220'}}/>
  <Button label="Confirmer l’association" disabled={locked||association!=='absente'||!code.trim()} onPress={()=>{void pair()}}/>
 </BottomSheet>}
 {panel==='disconnect'&&<BottomSheet title="Déconnecter Alfred" close={closePanel} dismissible={!locked}>
  <Text>Le dernier instantané publié directement sera retiré. Tu pourras associer à nouveau Alfred avec un nouveau code. Les réponses déjà données dans ChatGPT ne sont pas effacées.</Text>
  <Button label="Retirer l’association" destructive disabled={locked} onPress={()=>{void disconnect()}}/>
  {forgetAvailable&&<Link label="Ouvrir Alfred privé" disabled={locked} run={website}/>}
 </BottomSheet>}
 {panel==='forget'&&<BottomSheet title="Oublier l’association locale" close={closePanel} dismissible={!locked}>
  <Text>Cette action retire uniquement la clé et le jeton du téléphone. Retire d’abord l’association depuis ton Site privé pour révoquer l’accès distant.</Text>
  <Link label="Ouvrir Alfred privé" disabled={locked} run={website}/>
  <Button label="Effacer uniquement sur le téléphone" destructive disabled={locked} onPress={()=>{void forget()}}/>
 </BottomSheet>}
 </>;
}
