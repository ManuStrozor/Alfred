// Isolated GAS deployment. Only two public functions: alfredBank and doGet.
// No old consent, Sheets, Tasks, account identifiers or token ever returned to the APK.
// A closure, not just trailing underscores: neither RPC surface can name the
// bearer accessor, arbitrary HTTP transport or other internal functions.
const MB_PRIVATE_ = (() => {
const MB_UUID_=/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
function mbOk_(v,message){if(!v)throw new Error(message);}
function mbOwner_(){
  const cfg=PropertiesService.getScriptProperties(), owner=(cfg.getProperty('ALFRED_BANK_OWNER')||'').trim().toLowerCase();
  mbOk_(owner && Session.getActiveUser().getEmail().toLowerCase()===owner && Session.getEffectiveUser().getEmail().toLowerCase()===owner,'Compte Google propriétaire requis.');
  const callback=cfg.getProperty('ALFRED_BANK_CALLBACK')||'';
  mbOk_(/^https:\/\/script\.google\.com\/macros\/s\/[\w-]{15,}\/exec$/.test(callback),'Configurer le retour privé du déploiement bancaire.');
  return {props:PropertiesService.getUserProperties(), callback};
}
function mbLock_(work){
  const c=mbOwner_(), l=LockService.getUserLock();
  mbOk_(l.tryLock(1500),'Une lecture est en cours. Réessayer.');
  try{return work(c);}finally{l.releaseLock();}
}
function mbB64_(value){return Utilities.base64EncodeWebSafe(value).replace(/=+$/,'');}
function mbId_(s){return mbB64_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s,Utilities.Charset.UTF_8));}
// Called from the legacy project as a library: ScriptCache/ScriptProperties belong to
// this library. UserProperties do NOT have to cross projects. No credential getter.
function mbTicket_(c,editor){
  const cfg=PropertiesService.getScriptProperties(), bridge=cfg.getProperty('ALFRED_BANK_SIGNER_WEB')||'';
  if(!editor && !bridge)return {editor:true};
  mbOk_(editor||/^https:\/\/script\.google\.com\/macros\/s\/[\w-]{15,}\/exec$/.test(bridge),'Configurer la passerelle privée du signataire.');
  const ticket=Utilities.getUuid()+Utilities.getUuid();
  CacheService.getScriptCache().put('MB_CHALLENGE',ticket,600);
  if(editor)return {ticket};
  return {url:bridge+'/alfred-lecture?ticket='+encodeURIComponent(ticket)};
}
function alfredReceiveSignature(ticket,value){
  // Write-only. A caller cannot retrieve the lease. Verify owner and one-time challenge.
  mbOwner_();const l=LockService.getScriptLock();mbOk_(l.tryLock(1500),'Passerelle occupée.');
  try{
    const cache=CacheService.getScriptCache();
    mbOk_(typeof ticket==='string' && ticket.length===72 && cache.get('MB_CHALLENGE')===ticket,'Invitation expirée ou inconnue.');
    const m=/^Bearer ([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+$/.exec(value);
    mbOk_(m && value.length<4096,'Signature de service invalide.');
    const decode=x=>JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(x)).getDataAsString());
    const h=decode(m[1]),p=decode(m[2]),now=Math.floor(Date.now()/1000),kid=PropertiesService.getScriptProperties().getProperty('ALFRED_BANK_APP_ID');
    mbOk_(MB_UUID_.test(kid)&&h.alg==='RS256'&&h.kid===kid&&p.iss==='enablebanking.com'&&p.aud==='api.enablebanking.com'&&Number.isInteger(p.iat)&&p.iat<=now+30&&p.iat>=now-120&&Number.isInteger(p.exp)&&p.exp>now+90&&p.exp<=now+1500,'Signature non conforme à l’application attendue.');
    cache.remove('MB_CHALLENGE');cache.put('MB_LEASE',JSON.stringify({kid,value,exp:p.exp}),Math.min(1440,p.exp-now-15));
    return true;
  }finally{l.releaseLock();}
}
function mbLease_(){const c=CacheService.getScriptCache(),raw=c.get('MB_LEASE');if(!raw)return null;const r=JSON.parse(raw);return r.exp*1000>Date.now()+15000?r:null;}
function mbAuth_(c){
  const r=c.auth||mbLease_();mbOk_(r,'Ouvrir la passerelle privée pour autoriser la lecture.');
  return c.auth=r;
}
function mbApi_(c,path,method,payload){
  const out=UrlFetchApp.fetch('https://api.enablebanking.com'+path,{method:method||'get',headers:{Authorization:mbAuth_(c).value,Accept:'application/json'},contentType:'application/json',...(payload?{payload:JSON.stringify(payload)}:{}),followRedirects:false,muteHttpExceptions:true});
  const http=out.getResponseCode();
  if(method==='delete' && http===404)return null;
  mbOk_(http>=200&&http<300,'Enable Banking : HTTP '+http+'.');
  if(method==='delete')return null;
  try{return JSON.parse(out.getContentText());}catch(_){throw Error('Réponse non lisible.');}
}
function mbProduction_(c){
  const a=mbApi_(c,'/application');
  mbOk_(a.kid===mbAuth_(c).kid && a.environment==='PRODUCTION' && a.active===true && (a.services||[]).includes('AIS'),'L’application de production existante doit être active en lecture AIS.');
  mbOk_(Array.isArray(a.redirect_urls)&&a.redirect_urls.includes(c.callback),'Autoriser l’URL exacte du retour privé dans Enable Banking.');
}
function mbBanks_(c){
  const res=mbApi_(c,'/aspsps?country=FR&service=AIS&psu_type=personal');
  mbOk_(Array.isArray(res.aspsps),'Liste des banques indisponible.');
  return res.aspsps.filter(a=>a.country==='FR' && typeof a.name==='string' && !/mock|sandbox/i.test(a.name));
}
function mbStored_(c,key){const x=c.props.getProperty('ALFRED_MB1_'+key);return x?JSON.parse(x):null;}
function mbSave_(c,key,value){if(value===null)c.props.deleteProperty('ALFRED_MB1_'+key);else c.props.setProperty('ALFRED_MB1_'+key,JSON.stringify(value));}
function mbStatus_(c){const s=mbStored_(c,'SESSION');return s?{status:s.until>Date.now()?'active':'expired',institution:s.bank,until:s.until,accounts:s.accounts.map(a=>({key:a.key,label:a.label,currency:a.currency}))}:{status:'none',accounts:[]};}
function mbBegin_(c,bank){
  mbOk_(!mbStored_(c,'SESSION'),'Révoquer la précédente autorisation mobile avant de continuer.');
  mbProduction_(c); const a=mbBanks_(c).find(b=>b.name===bank);
  mbOk_(a,'Choisir une banque de la liste France.');
  const span=Math.min(86400,Number(a.maximum_consent_validity)||86400);mbOk_(span>=600,'Durée de consentement incompatible.');
  const until=Date.now()+(span-60)*1000,state=Utilities.getUuid()+Utilities.getUuid();
  const r=mbApi_(c,'/auth','post',{access:{valid_until:new Date(until).toISOString(),balances:true,transactions:true},aspsp:{name:a.name,country:'FR'},state,redirect_url:c.callback,psu_type:'personal'});
  mbOk_(/^https:\/\/(?:auth|tilisy)\.enablebanking\.com\/ais\/[^\s\\#]+$/.test(r.url),'Adresse de consentement inattendue.');
  mbSave_(c,'PENDING',{state,bank:a.name,deadline:Date.now()+10*60000,until});return {url:r.url};
}
function mbCallback_(c,p){
  const pending=mbStored_(c,'PENDING');
  mbOk_(pending && typeof p.state==='string' && p.state===pending.state && Date.now()<pending.deadline,'Retour inconnu ou expiré.');
  mbAuth_(c);mbSave_(c,'PENDING',null);
  mbOk_(!mbStored_(c,'SESSION') && !p.error && typeof p.code==='string' && p.code.length>0 && p.code.length<=2048,'Autorisation refusée, absente ou déjà utilisée.');
  const s=mbApi_(c,'/sessions','post',{code:p.code});
  mbOk_(MB_UUID_.test(s.session_id),'Session invalide.');
  // Even an incompatible session must remain revocable, never readable.
  const stored={id:s.session_id,until:0,bank:pending.bank,accounts:[]};mbSave_(c,'SESSION',stored);
  mbOk_(s.aspsp && s.aspsp.country==='FR' && s.aspsp.name===pending.bank && s.psu_type!=='business','Établissement ou type inattendu.');
  const until=Math.min(pending.until,Date.parse(s.access?.valid_until));mbOk_(until>Date.now(),'Autorisation expirée.');
  const seen=new Set(), accounts=[];
  for(const a of s.accounts||[]){
    if(a.currency!=='EUR'||!MB_UUID_.test(a.uid)||!a.identification_hash)continue;
    const key=mbId_('FR|'+pending.bank+'|'+a.identification_hash);mbOk_(!seen.has(key),'Identité de compte ambiguë.');seen.add(key);
    const suffix=String(a.account_id?.iban||'').slice(-4), label=(typeof a.name==='string'?a.name.slice(0,55):'Compte en euros')+(suffix?' · '+suffix:'');
    accounts.push({key,uid:a.uid,currency:'EUR',label});
  }
  mbOk_(accounts.length>0 && accounts.length<=18,'Aucun compte EUR compatible ou trop de comptes. Révoquer cette autorisation.');
  mbSave_(c,'SESSION',{...stored,until,accounts});
}
function doGet(e){
  let ok=false;
  try{mbLock_(c=>mbCallback_(c,e&&e.parameter||{}));ok=true;}catch(_){}
  return HtmlService.createHtmlOutput(ok?'Autorisation reçue. Ferme cet onglet, reviens dans Alfred et touche « Actualiser les comptes ».':'Autorisation non enregistrée. Reviens dans Alfred pour vérifier ou recommencer.').setTitle('Alfred · Banque');
}
function mbCents_(amount){
  mbOk_(amount?.currency==='EUR' && typeof amount.amount==='string' && /^-?\d{1,12}(?:\.\d{1,2})?$/.test(amount.amount),'Montant ou devise incompatible.');
  const [whole,frac='']=amount.amount.replace('-','').split('.');return (amount.amount.startsWith('-')?-1:1)*(Number(whole)*100+Number(frac.padEnd(2,'0')));
}
function mbRead_(c,key,from){
  const s=mbStored_(c,'SESSION'),a=s?.accounts.find(x=>x.key===key);
  mbOk_(a && s.until>Date.now(),'Aucun consentement actif pour ce compte.');
  const today=Utilities.formatDate(new Date(),'Europe/Paris','yyyy-MM-dd'), day=from||new Date(Date.parse(today)-29*86400000).toISOString().slice(0,10);
  mbOk_(/^\d{4}-\d{2}-\d{2}$/.test(day) && day<=today && Date.parse(day)>=Date.parse(today)-89*86400000,'Lecture limitée à 90 jours; vérifier la dernière synchronisation.');
  const path='/accounts/'+a.uid, balances=mbApi_(c,path+'/balances').balances;
  mbOk_(Array.isArray(balances),'Solde absent.');const suitable=balances.filter(b=>b.balance_amount?.currency==='EUR'),type=['ITBD','CLBD'].find(t=>suitable.some(b=>b.balance_type===t)), hits=suitable.filter(b=>type && b.balance_type===type);
  mbOk_(hits.length===1,'La banque ne donne pas un solde comptabilisé non ambigu.');
  const until=hits[0].reference_date||today;mbOk_(/^\d{4}-\d{2}-\d{2}$/.test(until)&&until>=day&&until<=today,'Date du solde incompatible.');
  const balance=mbCents_(hits[0].balance_amount), rows=new Map(), seen=new Set();let cursor='';
  for(let n=0;n<40;n++){
    const q='?transaction_status=BOOK&date_from='+day+'&date_to='+until+(cursor?'&continuation_key='+encodeURIComponent(cursor):'');
    const page=mbApi_(c,path+'/transactions'+q);mbOk_(Array.isArray(page.transactions),'Page bancaire incomplète.');
    for(const t of page.transactions){
      if(t.status&&t.status!=='BOOK')continue;
      mbOk_(typeof t.entry_reference==='string' && t.entry_reference.length>0 && t.entry_reference.length<=512,'Référence bancaire stable absente.');
      const date=t.booking_date,amt=mbCents_(t.transaction_amount);mbOk_(typeof date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && date>=day && date<=until && amt>=0 && ['CRDT','DBIT'].includes(t.credit_debit_indicator),'Date, montant ou sens incompatible.');
      const id=mbId_(key+'|'+t.entry_reference),counter=t.credit_debit_indicator==='DBIT'?t.creditor:t.debtor;
      const label=String((t.remittance_information||[])[0]||counter?.name||'Opération bancaire').slice(0,130);
      const entry={id,date,cents:amt*(t.credit_debit_indicator==='DBIT'?-1:1),label};
      const prev=rows.get(id);mbOk_(!prev||(prev.cents===entry.cents&&prev.date===entry.date&&prev.label===entry.label),'Deux opérations incompatibles portent la même référence.');
      rows.set(id,entry);mbOk_(rows.size<=3000,'Relevé trop volumineux.');
    }
    cursor=page.continuation_key;if(!cursor)return {key,institution:s.bank,accountName:a.label,currency:'EUR',from:day,asOf:until,balance,entries:[...rows.values()]};
    mbOk_(typeof cursor==='string'&&cursor.length<4096&&!seen.has(cursor),'Pagination incohérente.');seen.add(cursor);
  }throw Error('Limite de pagination atteinte; aucun relevé partiel.');
}
function alfredBank(action,arg){
  return mbLock_(c=>{
    if(action==='status')return {...mbStatus_(c),leaseReady:!!mbLease_()};
    if(action==='lease')return mbTicket_(c,false);
    if(action==='editorLease')return mbTicket_(c,true);
    if(action==='banks'){mbProduction_(c);return {banks:mbBanks_(c).map(b=>b.name).sort()};}
    if(action==='begin')return mbBegin_(c,arg?.bank);
    if(action==='sync')return mbRead_(c,arg?.key,arg?.from);
    if(action==='revoke'){const s=mbStored_(c,'SESSION');if(s)mbApi_(c,'/sessions/'+s.id,'delete');mbSave_(c,'PENDING',null);mbSave_(c,'SESSION',null);return {status:'none',accounts:[]};}
    throw Error('Action non autorisée.');
  });
}

return Object.freeze({bank:alfredBank, receive:alfredReceiveSignature, callback:doGet});
})();
function alfredBank(action,arg){return MB_PRIVATE_.bank(action,arg);}
function alfredReceiveSignature(ticket,value){return MB_PRIVATE_.receive(ticket,value);}
function doGet(e){return MB_PRIVATE_.callback(e);}
