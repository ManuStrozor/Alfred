import {bankRefreshResult,bankRefreshTitle,type BankRefreshResult} from './src/data/bankSyncResult';
import {BottomSheet,showAlfredMessage} from './src/design/AlertPanel';
import {DateSelector} from './src/design/DateSelector';
import {pendingDisplay,validatePendingRead} from './src/data/bankPending';
import {observationGapLabel} from './src/data/bankReconcile';
import {historyStart,customHistoryValid,twoYearsBefore} from './src/design/operationList';
import React,{useEffect,useRef,useState,useImperativeHandle,useMemo,useCallback,memo} from 'react';
import {Linking,Image,AppState,useWindowDimensions,FlatList,type ListRenderItem} from 'react-native';
import {savedPair,savePair,forget,savedBankBrands,saveBankBrands,savedBankReturn,saveBankReturn,clearBankReturn,rpc,type Pair,originOK} from './src/data/privateBank';
import {appReturnOrigin,supportsBankReturn,isBankReturn,completeBankReturn,type BankReturn} from './src/data/bankReturn';
import {migrateBankPair} from './src/data/bankPairMigration';
import {type LiveRepository,type Statement,type HistoricalStatement,type HistoricalImportMode,type BankAccountKind} from './src/data/liveBank';
import {Text,TextInput,View,Pressable} from './src/design/nativeTheme';
import {logoURL,mergeBrands,type BankBrands} from './src/design/bankBrands';
import {availableCatalogBanks,bankGridLayout,BANK_GRID_GAP,BANK_GRID_INITIAL_ROWS,BANK_GRID_BATCH_ROWS,BANK_GRID_WINDOW} from './src/design/bankCatalog';
import {Card,Button,ListRow,EmptyState,SearchField} from './src/design/components';
type Acct={key:string;label:string;currency:string;accountKind?:BankAccountKind};
type Bank={name:string;logo?:string|null};
type Connection={institution:string;logo?:string|null;status:'active'|'expired';until:number;accounts:Acct[]};
type Pending={institution:string;ready:boolean;returnId?:string;unknown?:boolean};
const parisToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date());
const button=(name:string,run:()=>void,disabled=false,selected?:boolean)=><Button key={name} label={name} accessibilityLabel={name==='+'?'Ajouter une banque':name==='↻'?'Synchroniser toutes les banques':name} onPress={run} disabled={disabled} selected={selected} secondary={name!=='Déconnecter'} destructive={name==='Déconnecter'}/>;
const Logo=memo(function Logo({name,value,size=36,identify=false}:{name:string;value?:string|null;size?:number;identify?:boolean}){
 const url=logoURL(value),[failed,setFailed]=useState(false);
 useEffect(()=>setFailed(false),[url]);
 const image=!!url&&!failed;
 return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{width:size,minHeight:size,...(!identify||image?{height:size}:{}),borderRadius:9,backgroundColor:image?'#ffffff':'#363655',alignItems:'center',justifyContent:'center',overflow:'hidden'}}>{image&&url?<Image accessible={false} accessibilityIgnoresInvertColors source={{uri:url}} style={{width:Math.max(1,size-5),height:Math.max(1,size-5)}} resizeMode="contain" onError={()=>setFailed(true)}/>:<Text style={{fontWeight:'700',...(identify?{fontSize:12,textAlign:'center',paddingHorizontal:4,paddingVertical:5}:{color:'#c7d2fe'})}}>{identify?name:name.slice(0,2).toUpperCase()}</Text>}</View>;
});
/** The shared panel owns dismissal; this single native FlatList owns scrolling.
 * It virtualizes rows (numColumns), not the provider results. Only mounted
 * tiles request logos, and search updates here, not the entire bank panel. */
const catalogKey=(bank:Bank)=>bank.name;
const BankGridSeparator=()=> <View style={{height:BANK_GRID_GAP}}/>;
function BankCatalogGrid({banks,connections,disabled,onSelect}:{banks:readonly Bank[];connections:readonly {institution:string}[];disabled:boolean;onSelect:(name:string)=>void}){
 const {width,height,fontScale}=useWindowDimensions(),[measured,setMeasured]=useState(0),[query,search]=useState('');
 const list=useRef<FlatList<Bank>>(null),sheetWidth=Math.max(1,width-42);
 const layout=useMemo(()=>bankGridLayout(measured?Math.min(measured,sheetWidth):sheetWidth,fontScale),[measured,sheetWidth,fontScale]);
 const results=useMemo(()=>availableCatalogBanks(banks,connections,query),[banks,connections,query]);
 const setQuery=useCallback((value:string)=>{search(value);list.current?.scrollToOffset({offset:0,animated:false});},[]);
 const renderBank=useCallback<ListRenderItem<Bank>>(({item:bank})=><Pressable accessibilityRole="button" accessibilityLabel={bank.name} accessibilityState={{disabled}} disabled={disabled} onPress={()=>onSelect(bank.name)} style={{width:layout.tileWidth,minHeight:layout.tileHeight,padding:8,borderRadius:12,backgroundColor:'#20202f',alignItems:'center',justifyContent:'center',opacity:disabled?.45:1}}><Logo name={bank.name} value={bank.logo} size={layout.logoSize} identify/></Pressable>,[disabled,onSelect,layout]);
 // The search input stays the first scrollable item, as in the original
 // sheet. A column-count change remounts FlatList (React Native requirement),
 // not this owner, so the query survives rotation and larger text settings.
 return <FlatList<Bank> key={layout.columns} ref={list} data={results} keyExtractor={catalogKey} numColumns={layout.columns} renderItem={renderBank}
  ListHeaderComponent={<SearchField label="Rechercher une banque" value={query} set={setQuery}/>} ListHeaderComponentStyle={{marginBottom:12}} ListEmptyComponent={<EmptyState>Aucune banque correspondante.</EmptyState>}
  columnWrapperStyle={layout.columns>1?{gap:BANK_GRID_GAP}:undefined} ItemSeparatorComponent={BankGridSeparator} contentContainerStyle={{paddingBottom:4}}
  initialNumToRender={BANK_GRID_INITIAL_ROWS} maxToRenderPerBatch={BANK_GRID_BATCH_ROWS} windowSize={BANK_GRID_WINDOW} updateCellsBatchingPeriod={50}
  removeClippedSubviews={false} keyboardShouldPersistTaps="handled" nestedScrollEnabled style={{alignSelf:'stretch',maxHeight:height,flexGrow:0,flexShrink:1,minHeight:0}}
  onLayout={e=>{const next=e.nativeEvent.layout.width;setMeasured(previous=>previous===next?previous:next);}}/>;
}
export type LocalAccess=<T>(fn:(r:LiveRepository)=>Promise<T>)=>Promise<T>;
export type {BankRefreshResult} from './src/data/bankSyncResult';
export type BankRefreshHandle={sync:(onStart:()=>void)=>Promise<BankRefreshResult|null>};
export function LiveBankPanel({localAccess,commit,commitHistory,locked,visible=true,onReturn,refreshRef,onBrands,onSyncError,onSuccessfulImport,onBankActivity}:{onSuccessfulImport?:()=>void;onBankActivity?:(busy:boolean)=>void;onBrands?:(brands:BankBrands)=>void;refreshRef:React.Ref<BankRefreshHandle>;onReturn:()=>void;localAccess:LocalAccess;commit:(s:Statement)=>Promise<number|null>;commitHistory:(s:HistoricalStatement,mode:HistoricalImportMode)=>Promise<number|null>;locked:boolean;visible?:boolean;onSyncError?:(error:string)=>void}){
 const brandsRef=useRef<BankBrands>({}),brandWrites=useRef(Promise.resolve()),brandRead=useRef(false);
 const [expiryTick,setExpiryTick]=useState(Date.now());
 useEffect(()=>{const timer=setInterval(()=>setExpiryTick(Date.now()),60000);const listener=AppState.addEventListener('change',state=>{if(state==='active')setExpiryTick(Date.now());});return()=>{clearInterval(timer);listener.remove();};},[]);
 const [pair,pairing]=useState<Pair|null>(null),[loaded,setLoaded]=useState(false),[url,setUrl]=useState(''),[token,secret]=useState(''),[busy,wait]=useState(false),latch=useRef(false);
 const [pairEditor,setPairEditor]=useState(false);
 const [resume,setResume]=useState(1),handledResume=useRef(0),localReturn=useRef<BankReturn|null>(null);
 const [banks,setBanks]=useState<Bank[]>([]),[catalog,setCatalog]=useState(false),[connections,connect]=useState<Connection[]>([]),[pending,setPending]=useState<Pending|null>(null),[selected,setSelected]=useState(''),[selectedAccount,setSelectedAccount]=useState(''),[days,setDays]=useState<30|60|90>(90),[custom,setCustom]=useState(false),[fromDate,setFromDate]=useState(()=>historyStart(parisToday(),90)),[toDate,setToDate]=useState(parisToday);
 const closePair=()=>{setPairEditor(false);setUrl('');secret('')};
 const closeBank=()=>{setSelected('');setSelectedAccount('');setCustom(false)};
 useEffect(()=>{if(!visible){closePair();closeBank();setCatalog(false)}},[visible]);
 const note=(message:string,modal=true,title='Connexions bancaires')=>{if(message&&modal)showAlfredMessage(title,message);};
 useEffect(()=>{savedPair().then(async x=>{if(x){brandsRef.current=await savedBankBrands();onBrands?.(brandsRef.current);localReturn.current=await savedBankReturn(x.origin);}pairing(x);}).catch(()=>note('Impossible de lire le coffre du téléphone.')).finally(()=>setLoaded(true));},[]);
 const run=(fn:()=>Promise<unknown>)=>{if(latch.current||locked)return;latch.current=true;wait(true);onBankActivity?.(true);note('');void fn().catch(e=>{const message=e?.message||'Connexion indisponible.';note(message,true,'Erreur bancaire');onSyncError?.(message);}).finally(()=>{latch.current=false;wait(false);onBankActivity?.(false);});};
 const expires=(b:Connection)=>b.status!=='active'||b.until<=expiryTick;
 const remainingDays=(b:Connection)=>Math.max(0,Math.ceil((b.until-expiryTick)/86400000));
 const readState=(r:any)=>{
  if(r.protocol!==2||!Array.isArray(r.connections)||r.connections.length>12||!r.connections.every((b:any)=>typeof b.institution==='string'&&['active','expired'].includes(b.status)&&Number.isFinite(b.until)&&Array.isArray(b.accounts)&&b.accounts.length<=18))throw Error('Mets le service Alfred à jour pour connecter plusieurs banques. Aucun changement de budget.');
  connect(r.connections);setPending(r.pending||null);return r.connections as Connection[];
 };
 const publishBrands=(next:BankBrands)=>{if(JSON.stringify(next)===JSON.stringify(brandsRef.current))return;brandsRef.current=next;onBrands?.(next);brandWrites.current=brandWrites.current.catch(()=>{}).then(()=>saveBankBrands(next)).catch(()=>{});};
 useEffect(()=>{if(loaded&&pair)publishBrands(mergeBrands(brandsRef.current,connections,banks));},[connections,banks,loaded,pair]);
 const request=(p:Pair,action:Parameters<typeof rpc>[1],args:object={},timeoutMs?:number)=>rpc(p,action,{...args,protocol:2},timeoutMs);
 const refresh=async(p:Pair,finish=false)=>readState(await request(p,finish?'finish':'status'));
 const listBanks=async(p:Pair)=>{const r=await request(p,'banks');if(!Array.isArray(r.institutions))throw Error('Catalogue indisponible.');setBanks(r.institutions.filter((x:any)=>typeof x.name==='string'));};
 useEffect(()=>{if(!visible||!pair)return;run(async()=>{await refresh(pair);try{await listBanks(pair);}catch{}});},[visible,pair?.origin,pair?.token]);
 // One metadata-only status read after upgrade when the logo cache is empty.
 // No account balances or transactions, no new endpoint, and no alerts if offline.
 useEffect(()=>{if(!loaded||!pair||visible||locked||busy||latch.current||brandRead.current||Object.keys(brandsRef.current).length||localReturn.current)return;brandRead.current=true;latch.current=true;wait(true);void refresh(pair).catch(()=>{}).finally(()=>{latch.current=false;wait(false);});},[loaded,pair,visible,locked,busy]);
 useEffect(()=>{const wake=()=>setResume(r=>r+1);const app=AppState.addEventListener('change',state=>{if(state==='active')wake();});const link=Linking.addEventListener('url',event=>{if(isBankReturn(event.url))wake();});void Linking.getInitialURL().then(url=>{if(isBankReturn(url))wake();}).catch(()=>{});return()=>{app.remove();link.remove();};},[]);
 useEffect(()=>{if(!loaded||!pair||locked||busy||latch.current||handledResume.current===resume)return;handledResume.current=resume;const marker=localReturn.current;if(!marker||marker.origin!==pair.origin)return;
  run(async()=>{try{
   const result=await completeBankReturn(marker,()=>request(pair,'status'),args=>request(pair,'finish',args));
   const list=readState(result.state);if(result.done){await clearBankReturn();localReturn.current=null;onReturn();if(result.connected)await syncAll(list.filter(b=>b.institution===marker.institution));else note('Connexion annulée ou expirée.');}
  }catch(e){await refresh(pair).catch(()=>{});onReturn();throw e;}});
 },[resume,loaded,pair?.origin,pair?.token,busy,locked]);
 const finishPending=async(p:Pair)=>{try{const marker=await savedBankReturn(p.origin);if(marker){const result=await completeBankReturn(marker,()=>request(p,'status'),args=>request(p,'finish',args));const list=readState(result.state);if(result.done){await clearBankReturn();localReturn.current=null;if(result.connected)await syncAll(list.filter(b=>b.institution===marker.institution));else note('Connexion annulée ou expirée.');}else note('Autorisation encore en attente.');}else await refresh(p,true);}catch(e){await refresh(p).catch(()=>{});throw e;}};

 const act=(label:string,fn:()=>Promise<unknown>)=>button(label,()=>run(fn),busy||locked);
 const fetchCurrent=async(b:Connection,a:Acct,deadline:number,p=pair)=>{
  if(!p)return {n:0,history:false,other:false};
  const today=parisToday(),since=await localAccess(r=>r.since(a.key)),from=since??historyStart(today,days);
  if(from<historyStart(today,90))throw Error('Dernière lecture trop ancienne pour la limite de 90 jours.');
  const result:Statement|HistoricalStatement=await request(p,'sync',{institution:b.institution,key:a.key,balanceMode:'available',instantBalance:true,otherBalance:true,historyIfBalanceUnavailable:!!since,metadata:true,referenceGap:true,reconcileVersion:3,matchVersion:1,pendingVersion:1,from},Math.max(1,deadline-Date.now()));
  // Old Worker still imports BOOK; report that the pending refresh was not available.
  try{result.pendingRead=validatePendingRead(result.pendingRead);}catch{result.pendingRead={status:'unavailable',observedAt:new Date().toISOString(),reason:'unavailable'};}
  if(result.key!==a.key||result.institution!==b.institution||result.from!==from)throw Error('Relevé incompatible.');
  if(result.referenceGap&&'historyOnly' in result)throw Error(result.referenceGap.withheld+' opération(s) non importées : références bancaires absentes ou ambiguës. Dernier solde conservé.');
  if('historyOnly' in result){if(!since||result.historyOnly!==true||(result.to!==today&&result.to!==parisToday())||!Array.isArray(result.balanceUnavailable))throw Error('Solde non vérifiable.');const n=await commitHistory(result,'current-fallback');if(n===null)throw Error('Import historique non appliqué.');return {n,history:true,other:false,pendingUnavailable:result.pendingRead.status!=='complete'};}
  if(!result.balanceKind)throw Error('Relevé incompatible.');
  if(result.referenceGap&&result.balanceKind==='booked')throw Error(result.referenceGap.withheld+' opération(s) non rapprochées : solde communiqué '+(result.balance/100).toLocaleString('fr-FR',{style:'currency',currency:'EUR'})+' ; dernier solde comptabilisé conservé.');
  if(since&&((await localAccess(r=>r.syncedBalanceKind(a.key)))==='other')!==(result.balanceKind==='other')){if(result.referenceGap)throw Error('Nature du solde différente et historique incomplet. Dernier état conservé.');if(result.metadataVersion!==1)throw Error('Nature du solde différente. Dernier solde conservé.');const history:HistoricalStatement={historyOnly:true,key:result.key,institution:result.institution,accountName:result.accountName,currency:result.currency,from:result.from,to:result.asOf,entries:result.entries,metadataVersion:1,pendingRead:result.pendingRead,...(result.reconcileVersion?{reconcileVersion:result.reconcileVersion,observations:result.observations,observationGap:result.observationGap}:{})};const n=await commitHistory(history,'current-fallback');if(n===null)throw Error('Import historique non appliqué.');return {n,history:true,other:false,pendingUnavailable:result.pendingRead.status!=='complete'};}
  const n=await commit(result);if(n===null)throw Error('Import non appliqué.');
  const saved=await localAccess(r=>r.loadAll()),gap=saved.bankReferenceGaps?.['eb:'+a.key];
  return {n,history:false,other:result.balanceKind==='other',gap,pendingUnavailable:result.pendingRead.status!=='complete',pending:pendingDisplay(saved).filter(t=>t.accountId==='eb:'+a.key&&!t.ignored).length,pendingUncertain:pendingDisplay(saved).some(t=>t.accountId==='eb:'+a.key&&!t.ignored&&t.uncertain)};
 };
 const syncAll=async(bs:Connection[],onStart?:()=>void,p=pair)=>{
  let count=0,history=0,n=0,pendingCount=0,started=false;const failures:string[]=[],warnings:string[]=[],skipped:string[]=[];
  const deadline=Date.now()+120000;
  accounts: for(const b of bs){
   if(b.status!=='active'||b.until<=Date.now()){failures.push(b.institution+' : autorisation expirée');continue;}
   for(const a of b.accounts){if(Date.now()>=deadline){warnings.push('Délai total de synchronisation atteint. Les comptes non lus restent inchangés ; tu peux les actualiser plus tard.');break accounts;}try{if((await localAccess(r=>r.removedAccounts())).includes('eb:'+a.key))continue;const seconds=await localAccess(r=>r.claimBankRead(a.key));if(seconds){skipped.push(b.institution+' : prochaine lecture dans '+Math.ceil(seconds/60)+' min.');continue;}if(!started){started=true;onStart?.();}const result=await fetchCurrent(b,a,deadline,p);n+=result.n;pendingCount+=result.pending??0;if(result.pendingUnavailable)warnings.push(b.institution+' : opérations en attente non vérifiées ; dernière liste conservée, impact budgétaire suspendu.');if(result.pendingUncertain)warnings.push(b.institution+' : une opération ne peut pas être distinguée d’une écriture comptabilisée ; impact en attente de vérification.');if(result.history){history++;warnings.push(b.institution+' : opérations seules importées, dernier solde conservé ; opérations en attente traitées séparément.');}else{count++;if(result.gap)warnings.push(b.institution+' : solde actualisé. '+(result.gap.observationGap?result.gap.observationGap.withheld+' ligne(s) inexploitable(s) : '+observationGapLabel(result.gap.observationGap)+'. Vérifie les opérations.':result.gap.withheld+' élément(s) à vérifier dans Opérations.'));if(result.other)warnings.push(b.institution+' : solde bancaire reçu. Vérifie les liquidités dans les réglages avant de l’inclure au budget.');}}catch(e){const message=e instanceof Error?e.message:'Lecture indisponible';failures.push(b.institution+' : '+message);if(message.includes('NO_SESSION')){setExpiryTick(Date.now());await refresh(p!).catch(()=>{});break;}}}
  }
  const result=bankRefreshResult({count,history,n,pendingCount,warnings,failures,skipped});note(result.message,!onStart,bankRefreshTitle(result.status));if(result.error)onSyncError?.(result.error);if(result.status==='success')onSuccessfulImport?.();return result;
 };
 // One latch for manual sync, pull-refresh and consent return, across all screens.
 useImperativeHandle(refreshRef,()=>({sync:async(onStart)=>{
  if(!loaded)return {message:'Connexion bancaire en cours de chargement.',status:'info'};
  if(!pair)return {message:'Aucun compte bancaire connecté.',status:'info'};
  if(latch.current||locked)return {message:'Une actualisation bancaire est déjà en cours.',status:'info'};
  latch.current=true;wait(true);onBankActivity?.(true);note('');
  try{return await syncAll(await refresh(pair),onStart);}
  catch(e){const message=e instanceof Error?e.message:'Lecture bancaire indisponible.';note(message,false);onSyncError?.(message);return {message,status:'error',error:message};}
  finally{latch.current=false;wait(false);onBankActivity?.(false);}
 }}));
 // Only the explicit all-bank Synchroniser control may migrate an existing pair.
 const synchronizeManually=async(p:Pair)=>{
  let bs:Connection[];
  try{bs=await refresh(p);}catch(error){
   if(p.origin!==appReturnOrigin||pending||localReturn.current)throw error;
   const keys=(await localAccess(r=>r.loadAll())).accounts.filter(a=>a.id.startsWith('eb:')).map(a=>a.id.slice(3));
   const migrated=await migrateBankPair(p,!!await savedBankReturn(p.origin),connections,keys,candidate=>request(candidate,'status'),savePair);
   p=migrated.pair;pairing(p);bs=readState(migrated.state);
  }
  await syncAll(bs,undefined,p);
 };
 const fetchCustom=async(b:Connection,a:Acct)=>{
  if(!pair)return;
  const from=fromDate.trim(),to=toDate.trim(),today=parisToday();
  if(!customHistoryValid(from,to,today))throw Error('Dates invalides : AAAA-MM-JJ.');
  if(!await localAccess(r=>r.since(a.key)))throw Error('Synchronise d’abord ce compte.');
  const seconds=await localAccess(r=>r.claimBankRead(a.key));if(seconds){note('Prochaine lecture de ce compte dans '+Math.ceil(seconds/60)+' min.');return;}
  const result:HistoricalStatement=await request(pair,'history',{institution:b.institution,key:a.key,from,to,referenceGap:true,reconcileVersion:3,matchVersion:1});
  if(result.referenceGap)throw Error(result.referenceGap.withheld+' opération(s) non importées : références bancaires absentes ou ambiguës.');
  if(!result.historyOnly||result.key!==a.key||result.institution!==b.institution||result.from!==from||result.to!==to||result.metadataVersion!==1)throw Error('Historique incompatible. Aucun import.');
  const n=await commitHistory(result,'custom');if(n===null)throw Error('Import historique non appliqué.');if(!result.observationGap)onSuccessfulImport?.();
  const dates=(result.observations??result.entries).map(t=>t.date).sort();
  note(n+' nouvelle(s) opération(s) · '+(result.observations?.length??result.entries.length)+' reçue(s). '+(dates.length?dates[0]+' → '+dates.at(-1):'Aucune opération.')+' Solde inchangé. La banque peut limiter l’historique.'+(result.observationGap?' '+result.observationGap.withheld+' ligne(s) inexploitable(s) : '+observationGapLabel(result.observationGap)+'.':''));
 };
 const begin=async(name:string)=>{
  if(!pair)return;
  const r=await request(pair,'begin',{bank:name,appReturn:supportsBankReturn(pair.origin)});
  if(typeof r.url!=='string'||!/^https:\/\/(?:auth|tilisy)\.enablebanking\.com\/ais\/[^\s\\#]+$/.test(r.url))throw Error('Adresse du fournisseur inattendue.');
  if(typeof r.returnId==='string'){await saveBankReturn({origin:pair.origin,institution:name,returnId:r.returnId});localReturn.current={origin:pair.origin,institution:name,returnId:r.returnId};}else{await clearBankReturn();localReturn.current=null;}
  setPending({institution:name,ready:false,returnId:r.returnId});setCatalog(false);await Linking.openURL(r.url);note('Termine l’autorisation auprès de '+name+'.');
 };
 const revoke=(b:Connection,renew:boolean)=>showAlfredMessage(renew?'Renouveler '+b.institution+' ?':'Déconnecter '+b.institution+' ?',renew?'Cette banque seule sera déconnectée avant la nouvelle autorisation. Les données et les autres banques restent intactes.':'Les opérations importées et les autres banques sont conservées.',[{text:'Annuler',style:'cancel'},{text:renew?'Renouveler':'Déconnecter',style:'destructive',onPress:()=>run(async()=>{if(!pair)return;readState(await request(pair,'revoke',{institution:b.institution}));setSelected('');if(renew)await begin(b.institution);else note('Banque déconnectée.');})}]);
 const disabled=busy||locked,{width,fontScale}=useWindowDimensions();
 const compact=width/fontScale<245;
 return <Card title="Connexions bancaires">
 
 {!loaded?<Text>Chargement…</Text>:!pair?<><Text>Appairage privé · lecture seule</Text>{button('Configurer l’appairage',()=>setPairEditor(true),disabled)}{pairEditor&&<BottomSheet title="Appairer ce téléphone" close={closePair} dismissible={!disabled}><Text>Appairage privé pour la lecture bancaire uniquement.</Text><TextInput value={url} editable={!busy} autoCapitalize="none" autoCorrect={false} onChangeText={v=>setUrl(v.trim())} placeholder="https://alfred.nom.workers.dev"/><TextInput value={token} editable={!busy} autoCapitalize="none" autoCorrect={false} autoComplete="off" secureTextEntry onChangeText={v=>secret(v.trim())} placeholder="Clé privée d’appairage"/>{button('Appairer ce téléphone',()=>run(async()=>{const p={origin:new URL(url).origin,token};await refresh(p);await savePair(p);pairing(p);closePair();}),!originOK(url)||!/^[-\w]{43}$/.test(token)||disabled)}</BottomSheet>}</>:<>
 {connections.length===0&&!pending&&<EmptyState>Aucune banque connectée.</EmptyState>}
 {pending&&<View style={{gap:6}}><Text>Connexion · {pending.institution}</Text>{pending.unknown?<><Text accessibilityRole="alert">Résultat du consentement incertain. Vérifie auprès de ta banque qu’aucune autorisation ne reste active, ou révoque-la, avant de recommencer. Alfred ne relancera pas cet échange.</Text>{button('J’ai vérifié auprès de la banque',()=>showAlfredMessage('Autorisation bancaire vérifiée ?', 'Confirme uniquement après avoir vérifié ou révoqué le consentement auprès de la banque. Cela efface le marqueur d’incertitude, sans révoquer un consentement distant.',[{text:'Annuler',style:'cancel'},{text:'Je confirme',onPress:()=>run(async()=>{readState(await request(pair,'cancel',{institution:pending.institution,acknowledgeUnknown:true}));await clearBankReturn();localReturn.current=null;note('Vérification enregistrée. Tu peux reprendre la connexion.');})}]),disabled)}</>:<>{act('Terminer la connexion',()=>finishPending(pair))}{!pending.ready&&button('Annuler la connexion',()=>showAlfredMessage('Annuler la connexion ?',pending.institution,[{text:'Conserver',style:'cancel'},{text:'Annuler la connexion',style:'destructive',onPress:()=>run(async()=>{readState(await request(pair,'cancel',{institution:pending.institution}));await clearBankReturn();localReturn.current=null;note('Connexion annulée.');})}]),disabled)}</>}</View>}
 {visible&&catalog&&!pending&&<BottomSheet title="Ajouter une banque" close={()=>{setCatalog(false)}} dismissible={!disabled} ownScroll><BankCatalogGrid banks={banks} connections={connections} disabled={disabled} onSelect={name=>run(()=>begin(name))}/></BottomSheet>}
 {connections.map(b=><View key={b.institution} style={{gap:7}}><ListRow accessibilityRole="button" accessibilityState={{expanded:selected===b.institution}} onPress={()=>{setSelected(selected===b.institution?'':b.institution);setSelectedAccount('');setCustom(false);}} ><Logo name={b.institution} value={b.logo||banks.find(x=>x.name===b.institution)?.logo}/><View style={{flex:1}}><Text style={{fontWeight:'700'}}>{b.institution}</Text><Text style={{fontSize:12,color:'#a5b4fc'}}>{expires(b)?'Autorisation à renouveler':b.accounts.length+' compte(s) · '+remainingDays(b)+' j'+(remainingDays(b)<=7?' · Renouvellement bientôt':'')}</Text></View><Text>{selected===b.institution?'▴':'▾'}</Text></ListRow>
 {visible&&selected===b.institution&&<BottomSheet title={b.institution} close={closeBank} dismissible={!disabled}>
 {!expires(b)&&act('Synchroniser cette banque',()=>syncAll([b]))}
 {b.accounts.map(a=><View key={a.key} style={{gap:5}}><Pressable accessibilityRole="button" accessibilityState={{expanded:selectedAccount===a.key}} onPress={()=>{setSelectedAccount(selectedAccount===a.key?'':a.key);setCustom(false);}} style={{minHeight:44,justifyContent:'center'}}><Text>{a.label}{a.accountKind==='savings'?' · Épargne':''} {selectedAccount===a.key?'▴':'▾'}</Text></Pressable>
 {selectedAccount===a.key&&!expires(b)&&<View style={{gap:6,paddingLeft:8}}><Text>Premier import</Text><View style={{flexDirection:'row',gap:5}}>{([30,60,90] as const).map(d=>button(d+' j',()=>setDays(d),disabled,days===d))}</View>{act('Synchroniser ce compte',async()=>{if((await localAccess(r=>r.removedAccounts())).includes('eb:'+a.key)){showAlfredMessage('Réactiver ce compte supprimé ?', 'Nouvel import local, sans restaurer les anciennes pochettes.',[{text:'Annuler',style:'cancel'},{text:'Réactiver',onPress:()=>run(async()=>{await localAccess(r=>r.reenableAccount(a.key));await syncAll([{...b,accounts:[a]}]);})}]);return;}await syncAll([{...b,accounts:[a]}]);})}{button('Période personnalisée',()=>{setFromDate(historyStart(parisToday(),90));setToDate(parisToday());setCustom(true)},disabled)}
 {custom&&<BottomSheet title="Import historique" close={()=>setCustom(false)} dismissible={!disabled}><View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{button('90 jours',()=>{setFromDate(historyStart(parisToday(),90));setToDate(parisToday())},disabled)}{button('2 ans',()=>{setFromDate(twoYearsBefore(parisToday()));setToDate(parisToday())},disabled)}</View><DateSelector label="Date de début" value={fromDate} set={setFromDate} max={toDate} disabled={disabled}/><DateSelector label="Date de fin" value={toDate} set={setToDate} min={fromDate} max={parisToday()} disabled={disabled}/>{b.institution.toLowerCase()==='revolut'&&fromDate.trim()<historyStart(parisToday(),90)&&<Text>Revolut : historique ancien limité après autorisation.</Text>}{button('Importer l’historique',()=>run(()=>fetchCustom(b,a)),disabled||!customHistoryValid(fromDate.trim(),toDate.trim(),parisToday()))}</BottomSheet>}</View>}</View>)}
 {(expires(b)||remainingDays(b)<=7)&&button('Renouveler',()=>revoke(b,true),disabled||!!pending)}{button('Déconnecter',()=>revoke(b,false),disabled||!!pending)}{b.accounts.length===0&&button('Comptes liés · Enable Banking',()=>{void Linking.openURL('https://enablebanking.com/cp/applications')},disabled)}</BottomSheet>}</View>)}
 <View style={{flexDirection:compact?'column':'row',alignItems:'stretch',gap:8}}>
  <View style={{flex:1,minWidth:0}}><Button label="Ajouter" accessibilityLabel="Ajouter une banque" onPress={()=>run(async()=>{if(!banks.length)await listBanks(pair);setCatalog(!catalog);})} disabled={disabled||!!pending} secondary/></View>
  <View style={{flex:1,minWidth:0}}><Button label="Synchroniser" accessibilityLabel="Synchroniser toutes les banques" onPress={()=>run(()=>synchronizeManually(pair))} disabled={disabled||!!pending} secondary/></View>
 </View>
 {button('Oublier l’appairage',()=>showAlfredMessage('Oublier l’appairage ?','Seule la clé d’appairage de ce téléphone sera oubliée. Les autorisations bancaires ne sont pas révoquées et les comptes, opérations et budgets déjà enregistrés restent sur le téléphone.',[{text:'Annuler',style:'cancel'},{text:'Oublier',style:'destructive',onPress:()=>run(async()=>{await brandWrites.current;await forget();brandsRef.current={};onBrands?.({});brandRead.current=false;localReturn.current=null;pairing(null);connect([]);setPending(null);setBanks([]);setCatalog(false);})}]),disabled)}
 </>}
 {busy&&<Text>En cours…</Text>}</Card>;
}
