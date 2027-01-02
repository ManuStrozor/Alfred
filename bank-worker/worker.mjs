// Metadata projection for owner-only local classification. Preserve documented
// transaction classification text and safely named provider classification fields.
// Do not forward arbitrary nested credentials/identifications, persons, accounts,
// addresses, timestamps, amounts, or request/session data.
const present=v=>v!==undefined&&v!==null&&v!==''&&(!Array.isArray(v)||v.length>0);
const safeKey=/^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const forbidden=/credential|password|token|secret|authorization|signature|session|identifier|identification|account|address|iban|bic|name|date|time|amount|balance|reference|(^|_)id($|_)|phone|email|key|card_number/i;
const classifier=/(code|type|category|status|purpose|description|classification|kind|method|channel|indicator)$/i;
export function classificationMetadata(t){
 const out={};let characters=0;
 const add=(path,v)=>{if(!['string','boolean','number'].includes(typeof v))return;if(Object.keys(out).length>=80||characters+path.length+String(v).length>4096)return;
  characters+=path.length+String(v).length;
  if(typeof v==='string'&&v.length<=250&&!/[\u0000-\u001f]/.test(v))out[path]=v;
  else if(typeof v==='boolean'||(typeof v==='number'&&Number.isSafeInteger(v)))out[path]=v;
 };
 const walk=(o,prefix='',depth=0)=>{
  if(!o||typeof o!=='object'||Array.isArray(o)||depth>3)return;
  for(const [k,v] of Object.entries(o)){
   if(!safeKey.test(k)||forbidden.test(k))continue;
   const path=prefix?prefix+'.'+k:k;
   if(classifier.test(k))add(path,v);
   if(v&&typeof v==='object'&&!Array.isArray(v))walk(v,path,depth+1);
  }
 };
 walk(t);
 // The actual classification information from EB's documented structures.
 for(const k of ['code','sub_code','description'])add('bank_transaction_code.'+k,t.bank_transaction_code?.[k]);
 if(Array.isArray(t.remittance_information))t.remittance_information.slice(0,8).forEach((v,i)=>add('remittance_information.'+i,v));
 for(const k of ['creditor','debtor','creditor_account','debtor_account','creditor_agent','debtor_agent','exchange_rate','reference_number','note'])add('presence.'+k,present(t[k]));
 add('presence.multiple_remittance',Array.isArray(t.remittance_information)&&t.remittance_information.length>1);
 return out;
}

const te=new TextEncoder(),td=new TextDecoder();
const RPC_MS=60000,PROVIDER_MS=15000,MAX_PROVIDER_BYTES=8*1024*1024,MAX_RPC_BYTES=24*1024*1024;
const valid=(v,m='Incompatible')=>{if(!v)throw new Error(m)};
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');
const un64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const hash=async s=>b64(await crypto.subtle.digest('SHA-256',te.encode(s)));
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const uuid=/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const tokenRE=/^[a-zA-Z0-9_-]{43}$/;
const methods=new Set(['status','banks','begin','finish','sync','history','revoke','cancel']);
const headers={'Cache-Control':'no-store, private','Pragma':'no-cache','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"};
const appOrigins=new Set(['https://alfred.manustrozor.workers.dev','https://alfred-bank.manustrozor.workers.dev']),appReturnPath='/app/return';
const assetLinks=[{relation:['delegate_permission/common.handle_all_urls'],target:{namespace:'android_app',package_name:'fr.manu.alfred.banque',sha256_cert_fingerprints:['3B:32:A7:DB:EF:E2:3A:9B:64:3C:F9:F5:F5:7D:DA:8C:D1:D1:84:1B:5E:9A:EB:16:64:FD:1B:96:B6:01:75:F2']}}];
const returnPage=()=>new Response('<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Retour dans Alfred</title><h1>Retour dans Alfred</h1><p>Ouvre Alfred pour vérifier la connexion bancaire.</p><p><a href="intent://bank-return#Intent;scheme=alfred-prive;package=fr.manu.alfred.banque;end">Ouvrir Alfred</a></p><p>Si le bouton ne fonctionne pas, reviens manuellement dans l’application.</p></html>',{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
const reply=(s,code=200)=>{
 const body=JSON.stringify(s);
 if(body.length>MAX_RPC_BYTES||te.encode(body).length>MAX_RPC_BYTES)return Response.json({error:'VOLUME'},{status:422,headers});
 return new Response(body,{status:code,headers:{...headers,'Content-Type':'application/json'}});
};
const fail=(code)=>reply({error:code},code===401?401:400);
const strEQ=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;};
async function authenticated(r,e){const m=/^Bearer ([\w-]{43})$/.exec(r.headers.get('Authorization')||'');return !!m&&tokenRE.test(e.OWNER_TOKEN_HASH||'')&&strEQ(await hash(m[1]),e.OWNER_TOKEN_HASH);}
function www(e){const u=new URL(e.PUBLIC_ORIGIN);valid(u.protocol==='https:'&&u.href===u.origin+'/');return u.origin;}
function route(req,e){
 const u=new URL(req.url);if(u.origin!==www(e))return null;
 if(req.method==='GET'&&appOrigins.has(u.origin)&&!u.search&&u.pathname==='/.well-known/assetlinks.json')return 'assetlinks';
 if(req.method==='GET'&&appOrigins.has(u.origin)&&!u.search&&u.pathname===appReturnPath)return 'appReturn';
 if(req.method==='GET'&&u.pathname==='/callback'&&req.url.length<=5000&&tokenRE.test(u.searchParams.get('state')||''))return 'callback';
 if(req.method==='POST'&&!u.search&&!req.headers.get('Origin')&&req.headers.get('Content-Type')?.startsWith('application/json')&&methods.has(u.pathname.slice(5))&&u.pathname.startsWith('/api/'))return u.pathname.slice(5);
 return null;
}
export default {async fetch(req,e){try{const a=route(req,e);if(!a)return new Response('Not found',{status:404,headers});if(a==='assetlinks')return reply(assetLinks);if(a==='appReturn')return returnPage();if(a!=='callback'&&!(await authenticated(req,e)))return fail(401);return await e.OWNER.get(e.OWNER.idFromName('single-owner-v1')).fetch(req);}catch{return fail(400);}}};
async function body(req){const reader=req.body?.getReader();if(!reader)return {};let n=0,s='';const dec=new TextDecoder();while(true){const {value,done}=await reader.read();if(done)break;n+=value.length;if(n>2048){await reader.cancel();throw Error('REQUEST');}s+=dec.decode(value,{stream:true});}return JSON.parse(s+dec.decode());}
async function jwt(e){valid(uuid.test(e.EB_APP_ID),'CONFIG');const pem=e.EB_PRIVATE_KEY||'';valid(pem.includes('-----BEGIN PRIVATE KEY-----'),'CONFIG');const bits=pem.replace(/-----[^\n]+?-----/g,'').replace(/\s/g,'');const key=await crypto.subtle.importKey('pkcs8',un64(bits),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);const now=Math.floor(Date.now()/1000),part=v=>b64(te.encode(JSON.stringify(v)));const msg=part({alg:'RS256',typ:'JWT',kid:e.EB_APP_ID})+'.'+part({iss:'enablebanking.com',aud:'api.enablebanking.com',iat:now,exp:now+120});return msg+'.'+b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,te.encode(msg)));}
async function terminalSessionError(res){
 const reader=res.body?.getReader();if(!reader)return false;
 const decoder=new TextDecoder();let size=0,text='';
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>8192){await reader.cancel();return false;}text+=decoder.decode(value,{stream:true});}
  const parsed=JSON.parse(text+decoder.decode());
  return parsed?.error==='EXPIRED_SESSION'||parsed?.error==='CLOSED_SESSION';
 }catch{return false;}finally{reader.releaseLock();}
}
async function providerJSON(res){
 if(Number(res.headers.get('content-length'))>MAX_PROVIDER_BYTES||!res.body)throw Error('VOLUME');
 const reader=res.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text='';
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX_PROVIDER_BYTES){await reader.cancel();throw Error('VOLUME');}text+=decoder.decode(value,{stream:true});}
  return JSON.parse(text+decoder.decode());
 }finally{reader.releaseLock();}
}
async function api(c,path,method='get',data){
 c.phase=path.endsWith('/balances')?'balances':path.includes('/transactions')?'transactions':path.startsWith('/sessions')?'sessions':path.startsWith('/aspsps')?'banks':path==='/auth'?'auth':path==='/application'?'application':'unknown';
 c.jwt??=await jwt(c.env);
 const left=(c.deadline??(Date.now()+RPC_MS))-Date.now();valid(left>0,'TIMEOUT');
 const signal=AbortSignal.timeout(Math.max(1,Math.min(PROVIDER_MS,left)));
 try{
  const res=await (c.transport||fetch)('https://api.enablebanking.com'+path,{method,headers:{Authorization:'Bearer '+c.jwt,Accept:'application/json','Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{}),redirect:'error',signal});
  if(method==='delete'&&/^\/sessions\/[a-f\d-]+$/i.test(path)){
   // Only explicit terminal responses are idempotent; never retry a blind mutation.
   if(res.status===404)return null;
   if((res.status===400||res.status===401)&&await terminalSessionError(res))return null;
  }
  if(res.status===401&&c.session&&(c.phase==='balances'||c.phase==='transactions')&&await terminalSessionError(res)){
   const ss=await sessions(c),expire=s=>({...s,until:Math.min(s.until,Date.now())});
   if(ss.primary?.id===c.session.id)await save(c,'session',expire(ss.primary));
   else if(ss.extra.some(s=>s.id===c.session.id))await save(c,'extra_sessions',ss.extra.map(s=>s.id===c.session.id?expire(s):s));
   throw Error('NO_SESSION');
  }
  if(signal.aborted)throw Error('TIMEOUT');
  valid(res.ok,'PROVIDER_'+res.status);
  return method==='delete'?null:await providerJSON(res);
 }catch(e){if(signal.aborted||e?.name==='AbortError'||e?.name==='TimeoutError')throw Error('TIMEOUT');throw e;}
}
async function aes(e){valid(tokenRE.test(e.STATE_KEY||''),'CONFIG');return crypto.subtle.importKey('raw',un64(e.STATE_KEY),'AES-GCM',false,['encrypt','decrypt']);}
async function load(c,k){const v=await c.db.get(k);if(!v)return null;return JSON.parse(td.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(v.iv),additionalData:te.encode(k)},await aes(c.env),un64(v.v))));}
async function save(c,k,value){if(!value){await c.db.delete(k);return;}const iv=crypto.getRandomValues(new Uint8Array(12));const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:te.encode(k)},await aes(c.env),te.encode(JSON.stringify(value)));await c.db.put(k,{iv:b64(iv),v:b64(data)});}
async function production(c){const a=await api(c,'/application');valid(a.kid===c.env.EB_APP_ID&&a.environment==='PRODUCTION'&&a.active===true&&a.services?.includes('AIS'),'NOT_PRODUCTION');valid(a.redirect_urls?.includes(c.cb),'CALLBACK_MISSING');}
async function banks(c){const v=await api(c,'/aspsps?country=FR&service=AIS&psu_type=personal');return v.aspsps.filter(a=>a.country==='FR'&&typeof a.name==='string'&&!a.sandbox&&!/mock|sandbox/i.test(a.name));}
// Keep the deployed encrypted primary session at its original key. Additional
// connections have their own bounded encrypted collection; old clients never see them.
const maxBanks=12;
const multi=arg=>arg.protocol===2;
// The French AIS catalogue may reference a brand image hosted under another
// country code. Keep the provider host/path boundary, not a FR-only asset rule.
export function bankLogo(value){
 if(typeof value!=='string'||value.length>512)return null;
 try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='enablebanking.com'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&/^\/brands\/[A-Z]{2}\/[^/]+\/$/.test(u.pathname)&&!/%(?:2f|5c|00|0a|0d)/i.test(u.pathname)?u.href:null;}catch{return null;}
}
async function sessions(c){
 const primary=await load(c,'session'),extra=await load(c,'extra_sessions')||[];
 valid(Array.isArray(extra)&&extra.length<=maxBanks,'SESSION');
 const all=[...(primary?[primary]:[]),...extra];
 valid(all.length<=maxBanks&&new Set(all.map(x=>x.bank)).size===all.length,'SESSION');
 return {primary,extra,all};
}
async function pending(c){
 for(const k of ['pending','pending_multi']){
  const p=await load(c,k);if(p&&(p.exchangeUnknown||p.deadline>Date.now()))return {k,p};if(p)await save(c,k,null);
 }
 return null;
}
async function begin(c,bank,arg){
 const ss=await sessions(c),modern=multi(arg);
 valid(modern?!ss.all.some(x=>x.bank===bank):!ss.all.length,'REVOKE_FIRST');
 valid(ss.all.length<maxBanks,'BANK_LIMIT');
 valid(!await pending(c),'PENDING');
 await production(c);const a=(await banks(c)).find(x=>x.name===bank);valid(a,'BANK');
 const advertised=a.maximum_consent_validity;
 const sec=Number.isSafeInteger(advertised)&&advertised>0&&advertised<=(8640000000000000-Date.now())/1000?advertised:86400;
 valid(sec>600);
 const until=Date.now()+(sec-60)*1000,state=random();
 const r=await api(c,'/auth','post',{access:{valid_until:new Date(until).toISOString(),balances:true,transactions:true},aspsp:{name:a.name,country:'FR'},state,redirect_url:c.cb,psu_type:'personal'});
 valid(/^https:\/\/(?:auth|tilisy)\.enablebanking\.com\/ais\/[^\s\\#]+$/.test(r.url),'BANK_URL');
 const deadline=Date.now()+600000,returnId=modern&&arg.appReturn===true&&appOrigins.has(www(c.env))?random():null;await save(c,modern?'pending_multi':'pending',{stateHash:await hash(state),bank:a.name,logo:bankLogo(a.logo),deadline,until,...(returnId?{returnId}:{})});await c.db.setAlarm(deadline+1000);return {url:r.url,...(returnId?{returnId}:{})};
}
async function callback(c,q){
 const pp=await pending(c);const p=pp?.p;
 valid(p&&!p.code&&strEQ(p.stateHash,await hash(q.get('state')||'')),'STATE');
 valid(q.getAll('state').length===1&&q.getAll('code').length<=1&&q.getAll('error').length<=1&&!(q.has('error')&&q.has('code')),'STATE');
 if(q.has('error')){await save(c,pp.k,null);return {ok:false,appReturn:!!p.returnId};}
 const code=q.get('code');valid(typeof code==='string'&&code.length>0&&code.length<2049,'CODE');
 delete p.stateHash;p.code=code;await save(c,pp.k,p);return {ok:true,appReturn:!!p.returnId};
}
export function bankAccountKind(v){return v==='SVGS'?'savings':v==='CACC'?'checking':'unknown';}
async function finish(c,arg){
 const pp=await pending(c);if(arg.returnId!==undefined){valid(multi(arg)&&tokenRE.test(arg.returnId)&&pp?.k==='pending_multi'&&strEQ(pp.p.returnId,arg.returnId)&&pp.p.bank===arg.institution,'PENDING');}
 if(pp?.p.exchangeUnknown)throw Error('SESSION_UNKNOWN');
 if(!pp?.p.code||(!multi(arg)&&pp.k!=='pending'))return;
 const p=pp.p,ss=await sessions(c);
 valid(!ss.all.some(x=>x.bank===p.bank)&&ss.all.length<maxBanks,'REVOKE_FIRST');
 // Persist an explicit uncertainty marker BEFORE exchanging the one-use code.
 // A lost response may have created consent provider-side; never replay blindly.
 await save(c,pp.k,{...p,code:undefined,exchangeUnknown:true});
 let s;try{s=await api(c,'/sessions','post',{code:p.code});valid(uuid.test(s.session_id),'SESSION');}catch{throw Error('SESSION_UNKNOWN');}
 // Once the provider returns an id, keep a revocable placeholder even if later
 // validation fails. No usable account is exposed until the response is valid.
 const sn={id:s.session_id,until:0,bank:p.bank,logo:p.logo||null,accounts:[]};
 const put=async row=>ss.primary||ss.extra.length?save(c,'extra_sessions',[...ss.extra,row]):save(c,'session',row);
 try{await put(sn);await save(c,pp.k,null);}catch{throw Error('SESSION_UNKNOWN');}
 valid(s.aspsp?.name===p.bank&&s.aspsp.country==='FR'&&s.psu_type!=='business','SESSION');
 sn.until=Math.min(p.until,Date.parse(s.access?.valid_until));valid(sn.until>Date.now(),'SESSION');
 const seen=new Set(ss.all.flatMap(x=>x.accounts.map(a=>a.key)));
 for(const a of s.accounts||[]){
  if(a.currency!=='EUR'||!uuid.test(a.uid)||!a.identification_hash)continue;
  const key=await hash('FR|'+p.bank+'|'+a.identification_hash);valid(!seen.has(key),'ACCOUNT');seen.add(key);
  const suffix=String(a.account_id?.iban||'').slice(-4);
  sn.accounts.push({key,uid:a.uid,currency:'EUR',accountKind:bankAccountKind(a.cash_account_type),label:((a.name||'Compte en euros').slice(0,55))+(suffix?' · '+suffix:'')});
 }
 valid(sn.accounts.length,'ACCOUNT_NOT_LINKED');valid(sn.accounts.length<=18,'ACCOUNT');await put(sn);
}
const summary=s=>({status:s.until>Date.now()?'active':'expired',institution:s.bank,until:s.until,accounts:s.accounts.map(({key,label,currency,accountKind})=>({key,label,currency,...(accountKind?{accountKind}:{})}))});
async function status(c,arg){
 const ss=await sessions(c);
 if(!multi(arg))return ss.primary?summary(ss.primary):{status:'none',accounts:[]};
 const pp=await pending(c);
 return {protocol:2,connections:ss.all.map(s=>({...summary(s),logo:bankLogo(s.logo)})),pending:pp?{institution:pp.p.bank,ready:!!pp.p.code,...(pp.p.exchangeUnknown?{unknown:true}:{}),...(pp.p.returnId?{returnId:pp.p.returnId}:{})}:null};
}
async function accountSession(c,arg){
 const ss=await sessions(c);
 const selected=multi(arg)?ss.all.find(s=>s.bank===arg.institution):ss.primary;
 const a=selected?.accounts.find(x=>x.key===arg.key);
 valid(a&&selected.until>Date.now(),'NO_SESSION');
 c.session=selected;return {s:selected,a};
}
async function revoke(c,arg){
 const ss=await sessions(c);
 if(multi(arg))valid(typeof arg.institution==='string'&&ss.all.some(s=>s.bank===arg.institution),'BANK');
 const s=multi(arg)?ss.all.find(x=>x.bank===arg.institution):ss.primary;
 if(s){await api(c,'/sessions/'+s.id,'delete');
  if(s===ss.primary)await save(c,'session',null);else{const next=ss.extra.filter(x=>x!==s);await save(c,'extra_sessions',next.length?next:null);}
 }
 const pp=await pending(c);
 if(pp&&!pp.p.exchangeUnknown&&(multi(arg)?pp.p.bank===s?.bank:pp.k==='pending'))await save(c,pp.k,null);
 return status(c,arg);
}
function cents(b){valid(b?.currency==='EUR'&&typeof b.amount==='string'&&/^-?\d{1,12}(?:\.\d{1,2})?$/.test(b.amount),'AMOUNT');const [w,f='']=b.amount.replace('-','').split('.');return (b.amount.startsWith('-')?-1:1)*(Number(w)*100+Number(f.padEnd(2,'0')));}
// EB AmountType: explicit currency and decimal string; never round or convert.
function transactionCents(b,direction){
 if(!b||typeof b.currency!=='string'||!b.currency)return {error:'currencyMissing'};
 if(b.currency!=='EUR')return {error:'currencyUnsupported'};
 if(typeof b.amount!=='string')return {error:'amountType'};
 const m=/^([+-]?)(\d{1,12})(?:\.(\d{1,64}))?$/.exec(b.amount.trim());
 if(!m)return {error:'amountFormat'};
 const [,sign,whole,fraction='']=m;
 if(/[1-9]/.test(fraction.slice(2)))return {error:'amountPrecision'};
 const value=Number(whole)*100+Number(fraction.slice(0,2).padEnd(2,'0'));
 if(value!==0&&((sign==='-'&&direction==='CRDT')||(sign==='+'&&direction==='DBIT')))return {error:'amountSign'};
 return {value};
}
const dateRe=/^\d{4}-\d{2}-\d{2}$/;
const aliases={ITAV:'ITAV',CLAV:'CLAV',ITBD:'ITBD',CLBD:'CLBD',XPCD:'XPCD',OTHR:'OTHR',InterimAvailable:'ITAV',interimAvailable:'ITAV',ClosingAvailable:'CLAV',closingAvailable:'CLAV',InterimBooked:'ITBD',interimBooked:'ITBD',ClosingBooked:'CLBD',closingBooked:'CLBD'};
const civil=d=>typeof d==='string'&&dateRe.test(d)&&!Number.isNaN(Date.parse(d))&&new Date(Date.parse(d)).toISOString().slice(0,10)===d;
const time=t=>typeof t==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(t)&&!Number.isNaN(Date.parse(t))?Date.parse(t):null;
// Available is deliberately not accounting balance. Never choose by the order of the provider response.
export function selectBankBalance(raw,today,preferAvailable,allowInstant=false,allowOther=false){
 valid(Array.isArray(raw)&&raw.length<=128,'BALANCE');
 const eur=raw.filter(b=>b?.balance_amount?.currency==='EUR').map(b=>({...b,type:Object.hasOwn(aliases,b.balance_type)?aliases[b.balance_type]:null}));
 const available=eur.filter(b=>b.type==='ITAV'||b.type==='CLAV');
 const booked=eur.filter(b=>b.type==='ITBD'||b.type==='CLBD');
 const instant=eur.filter(b=>b.type==='XPCD');
 const other=eur.filter(b=>b.type==='OTHR');
 const kind=preferAvailable&&available.length?'available':booked.length?'booked':preferAvailable&&allowInstant&&instant.length?'instant':preferAvailable&&allowOther&&other.length?'other':'booked';
 const candidates=kind==='available'?available:kind==='instant'?instant:kind==='other'?other:booked;
 if(!candidates.length){const types=[...new Set(raw.map(b=>['CLAV','CLBD','FWAV','INFO','ITAV','ITBD','OPAV','OPBD','OTHR','PRCD','VALU','XPCD'].includes(b?.balance_type)?b.balance_type:'UNKNOWN'))].sort();throw Error(allowInstant?'BALANCE_TYPES:'+types.join(','):'BALANCE');}
 // OTHR has no standard cash meaning. A dated OTHR must refer to today;
 // conflicting values are never resolved by arbitrary labels or timestamps.
 if(kind==='other'){
  valid(candidates.every(b=>b.reference_date==null||b.reference_date===today),'BALANCE');
  const values=candidates.map(b=>{try{return cents(b.balance_amount);}catch{throw Error('BALANCE');}});
  valid(new Set(values).size===1,'BALANCE');
  return {kind,type:'OTHR',asOf:today,balance:values[0],referenceDateKnown:candidates.every(b=>b.reference_date===today)};
 }
 const rows=candidates.map(b=>{const date=b.reference_date??null;valid(date===null||(civil(date)&&date<=today),'BALANCE');let value;try{value=cents(b.balance_amount);}catch{throw Error('BALANCE');}return {type:b.type,date,stamp:time(b.last_change_date_time),value};});
 // A missing date cannot establish that a conflicting balance is newer. If all dates are missing,
 // the endpoint is a current snapshot; identical amounts may be coalesced.
 if(rows.some(x=>x.date===null)&&rows.some(x=>x.date!==null))valid(new Set(rows.map(x=>x.value)).size===1,'BALANCE');
 const asOf=rows.some(x=>x.date===null)?today:rows.map(x=>x.date).sort().at(-1);
 let selected=rows.filter(x=>x.date===null||x.date===asOf);
 if(new Set(selected.map(x=>x.value)).size>1){
   valid(selected.every(x=>x.stamp!==null),'BALANCE');const latest=Math.max(...selected.map(x=>x.stamp));selected=selected.filter(x=>x.stamp===latest);
 }
 valid(selected.length&&new Set(selected.map(x=>x.value)).size===1,'BALANCE');
 // Only choose a label when values are equivalent, never choose an amount by label priority alone.
 const priority=kind==='available'?['ITAV','CLAV']:kind==='instant'?['XPCD']:['ITBD','CLBD'];
 const type=priority.find(t=>selected.some(x=>x.type===t));
 return {kind,type,asOf,balance:selected[0].value};
}

// A single complete bounded read. No synthetic data, retries or partial pages.
const reconcileMode=arg=>multi(arg)&&[1,2,3].includes(arg.reconcileVersion)?arg.reconcileVersion:0;
async function readRows(c,s,a,day,end,metadata,referenceGap=false,reconcile=0,matchVersion=0){
 const path='/accounts/'+a.uid,rows=new Map(),seen=new Set(),duplicates=new Map();let cursor='',total=0,missing=0;const observations=[],referenceCounts=new Map();const observationGap={withheld:0,missingDate:0,invalidDate:0,invalidAmount:0,invalidDirection:0,invalidStatus:0};
 const amountReasons={currencyMissing:0,currencyUnsupported:0,amountType:0,amountFormat:0,amountPrecision:0,amountSign:0};
 const quarantine=reason=>{observationGap.withheld++;observationGap[reason]++;};
 c.phase='transactions';let fingerprintKey=null;if(reconcile){try{fingerprintKey=await crypto.subtle.importKey('raw',un64(c.env.STATE_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);}catch{throw Error(reconcile>=2?'OBSERVATION_CRYPTO':'UNAVAILABLE');}}
 for(let i=0;i<35;i++){
  valid(s.until>Date.now(),'NO_SESSION');
  const q='?transaction_status=BOOK&date_from='+day+'&date_to='+end+(cursor?'&continuation_key='+encodeURIComponent(cursor):'');
  const p=await api(c,path+'/transactions'+q);valid(Array.isArray(p.transactions),'PAGE');
  for(const t of p.transactions){
   if(reconcile>=2&&typeof t?.status!=='string'){valid(++total<=3000,'VOLUME');quarantine('invalidStatus');continue;}
   valid(typeof t?.status==='string','ENTRY');if(t.status!=='BOOK')continue;
   const usable=typeof t.entry_reference==='string'&&t.entry_reference.trim().length>0&&t.entry_reference.length<=512;
   if(reconcile){valid(++total<=3000,'VOLUME');}else if(referenceGap){valid(++total<=3000,'VOLUME');if(!usable){missing++;continue;}}else valid(usable,'REFERENCE');
   const id=usable?await hash(a.key+'|'+t.entry_reference):null;
   if(reconcile>=2&&id)referenceCounts.set(id,(referenceCounts.get(id)||0)+1);
   let date=t.booking_date,dateSource='booking',amt;
   if(reconcile>=2){
    const inRange=d=>civil(d)&&d>=day&&d<=end;
    if(date==null||date===''){
     if(inRange(t.transaction_date)){date=t.transaction_date;dateSource='transaction';}
     else if(inRange(t.value_date)){date=t.value_date;dateSource='value';}
     else{quarantine('missingDate');continue;}
    }else if(!inRange(date)){quarantine('invalidDate');continue;}
    if(reconcile===3){
     if(!['CRDT','DBIT'].includes(t.credit_debit_indicator)){quarantine('invalidDirection');continue;}
     const normalized=transactionCents(t.transaction_amount,t.credit_debit_indicator);
     if(normalized.error){quarantine('invalidAmount');amountReasons[normalized.error]++;continue;}
     amt=normalized.value;
    }else{
     try{amt=cents(t.transaction_amount);}catch{quarantine('invalidAmount');continue;}
     if(amt<0){quarantine('invalidAmount');continue;}
     if(!['CRDT','DBIT'].includes(t.credit_debit_indicator)){quarantine('invalidDirection');continue;}
    }
   }else{amt=cents(t.transaction_amount);valid(civil(date)&&date>=day&&date<=end&&amt>=0&&['CRDT','DBIT'].includes(t.credit_debit_indicator),'ENTRY');}
   const counter=t.credit_debit_indicator==='DBIT'?t.creditor:t.debtor;
   const row={id,date,cents:amt===0?0:amt*(t.credit_debit_indicator==='DBIT'?-1:1),label:(reconcile>=2?(typeof t.remittance_information?.[0]==='string'&&t.remittance_information[0]||typeof counter?.name==='string'&&counter.name||'Opération bancaire'):String(t.remittance_information?.[0]||counter?.name||'Opération bancaire')).slice(0,130),...(metadata?{metadata:classificationMetadata(t)}:{})};
   if(reconcile){
    // Account-bound evidence, not an identifier: observations can be identical.
    // Only the normal sanitized projection crosses the Worker boundary.
    const normalize=v=>String(v??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase().slice(0,512);
    const redact=v=>v.replace(/\b[A-Z]{2}\d{2}[A-Z0-9 ]{12,34}\b/gi,'[compte]').replace(/[\u0000-\u001f]/g,' ');
    const mandate=matchVersion===1&&reconcile>=3&&t.credit_debit_indicator==='DBIT'&&t.reference_number_schema==='SDDM'&&typeof t.reference_number==='string'&&t.reference_number.trim().length>0&&t.reference_number.length<=250&&!/[\u0000-\u001f]/.test(t.reference_number)?t.reference_number.trim():null;
    const scrub=v=>mandate?redact(v.replaceAll(mandate,'[mandat]')):redact(v);
    const safeLabel=scrub(row.label).slice(0,130);
    const mandateEvidence=mandate?b64(await crypto.subtle.sign('HMAC',fingerprintKey,te.encode(JSON.stringify(['alfred-mandate-v1',a.key,mandate])))):null;
    const evidence=JSON.stringify(['alfred-reconcile-v1',a.key,date,row.cents,normalize(redact(row.label).slice(0,130)),normalize(t.reference_number),normalize(t.reference_number_schema),normalize(t.value_date),normalize(t.transaction_date)]);
    const fingerprint=b64(await crypto.subtle.sign('HMAC',fingerprintKey,te.encode(evidence)));
    if(id&&reconcile<2)referenceCounts.set(id,(referenceCounts.get(id)||0)+1);
    observations.push({reference:id,fingerprint,date,...(reconcile>=2?{dateSource}:{}),cents:row.cents,label:safeLabel,...(metadata?{metadata:{...(mandateEvidence?{mandate_evidence:mandateEvidence}:{}),...Object.fromEntries(Object.entries(row.metadata??{}).map(([k,v])=>[k,typeof v==='string'?scrub(v):v]))}}:{})});continue;
   }
   if(referenceGap&&rows.has(id)){duplicates.set(id,(duplicates.get(id)||1)+1);continue;}
   valid(!rows.has(id)||JSON.stringify(rows.get(id))===JSON.stringify(row),'REFERENCE');rows.set(id,row);valid(rows.size<=3000,'VOLUME');
  }
  cursor=p.continuation_key;if(!cursor){if(reconcile)return {entries:[],reconcileVersion:reconcile,observations:observations.map(o=>({...o,duplicate:!!o.reference&&referenceCounts.get(o.reference)>1,reference:o.reference&&referenceCounts.get(o.reference)===1?o.reference:null})),...(reconcile>=2&&observationGap.withheld?{observationGap:{...observationGap,...(reconcile===3&&observationGap.invalidAmount?{amountReasons}:{})}}:{})};const ambiguous=[...duplicates.values()].reduce((n,x)=>n+x,0);return referenceGap&&(missing||ambiguous)?{entries:[],referenceGap:{missing,ambiguous,withheld:total}}:{entries:[...rows.values()]};}
  valid(typeof cursor==='string'&&cursor.length<4096&&!seen.has(cursor),'PAGE');seen.add(cursor);
 }
 throw Error('VOLUME');
}
// Pending is a provisional snapshot, not an accounting ledger. Use an opt-in
// independent read; the provider's default date scope applies, no arbitrary
// booking date is required. Never turn transaction_id into a stable identity.
async function readPendingRows(c,s,a){
 const observedAt=new Date().toISOString();
 try{
  const path='/accounts/'+a.uid+'/transactions',rows=[],seen=new Set(),counts=new Map();let cursor='',total=0;
  const redact=v=>v.replace(/\b[A-Z]{2}\d{2}[A-Z0-9 ]{12,34}\b/gi,'[compte]').replace(/[\u0000-\u001f]/g,' ');
  for(let page=0;page<35;page++){
   valid(s.until>Date.now(),'NO_SESSION');
   const p=await api(c,path+'?transaction_status=PDNG'+(cursor?'&continuation_key='+encodeURIComponent(cursor):''));
   valid(Array.isArray(p?.transactions),'PAGE');
   for(const t of p.transactions){
    valid(++total<=3000&&t?.status==='PDNG','PENDING_INCOMPLETE');
    valid(['CRDT','DBIT'].includes(t.credit_debit_indicator),'PENDING_INCOMPLETE');
    const amt=transactionCents(t.transaction_amount,t.credit_debit_indicator);
    valid(!amt.error,'PENDING_INCOMPLETE');
    const ref=typeof t.entry_reference==='string'&&t.entry_reference.trim()&&t.entry_reference.length<=512?await hash(a.key+'|'+t.entry_reference):null;
    if(ref)counts.set(ref,(counts.get(ref)||0)+1);
    const date=[t.transaction_date,t.booking_date,t.value_date].find(civil)??null;
    const counter=t.credit_debit_indicator==='DBIT'?t.creditor:t.debtor;
    const label=redact(String(typeof t.remittance_information?.[0]==='string'&&t.remittance_information[0]||typeof counter?.name==='string'&&counter.name||'Opération bancaire')).slice(0,130);
    const metadata=Object.fromEntries(Object.entries(classificationMetadata(t)).map(([k,v])=>[k,typeof v==='string'?redact(v):v]));
    rows.push({reference:ref,date,cents:amt.value===0?0:amt.value*(t.credit_debit_indicator==='DBIT'?-1:1),label,metadata});
   }
   cursor=p.continuation_key;
   if(!cursor)return {status:'complete',observedAt,rows:rows.map(r=>({...r,reference:r.reference&&counts.get(r.reference)===1?r.reference:null}))};
   valid(typeof cursor==='string'&&cursor.length<4096&&!seen.has(cursor),'PAGE');seen.add(cursor);
  }
  throw Error('VOLUME');
 }catch(e){return {status:'unavailable',observedAt,reason:['PENDING_INCOMPLETE','PAGE','VOLUME'].includes(String(e?.message))?'incomplete':'unavailable'};}
}
const withPending=async(c,s,a,arg)=>multi(arg)&&arg.pendingVersion===1?{pendingRead:await readPendingRows(c,s,a)}:{};
async function sync(c,arg){
 const {s,a}=await accountSession(c,arg);
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date()),day=arg.from||new Date(Date.parse(today)-29*864e5).toISOString().slice(0,10);
 valid(civil(day)&&day<=today&&Date.parse(day)>=Date.parse(today)-89*864e5,'RANGE');
 const path='/accounts/'+a.uid;valid(arg.balanceMode===undefined||arg.balanceMode==='available','BALANCE');
 const raw=(await api(c,path+'/balances')).balances;let selected;try{selected=selectBankBalance(raw,today,arg.balanceMode==='available',arg.instantBalance===true,arg.otherBalance===true);}catch(e){if(arg.otherBalance===true&&arg.historyIfBalanceUnavailable===true&&arg.metadata===true&&/^BALANCE(?:_TYPES:[A-Z,]*)?$/.test(String(e?.message))&&Array.isArray(raw)&&raw.length<=128){const types=[...new Set(raw.map(b=>['CLAV','CLBD','FWAV','INFO','ITAV','ITBD','OPAV','OPBD','OTHR','PRCD','VALU','XPCD'].includes(b?.balance_type)?b.balance_type:'UNKNOWN'))].sort();return {historyOnly:true,key:a.key,institution:s.bank,accountName:a.label,currency:'EUR',from:day,to:today,...(await readRows(c,s,a,day,today,true,arg.referenceGap===true,reconcileMode(arg),arg.matchVersion===1?1:0)),metadataVersion:1,balanceUnavailable:types,...(await withPending(c,s,a,arg))};}if(arg.instantBalance===true&&String(e?.message)==='BALANCE'&&Array.isArray(raw)&&raw.length<=128){const types=[...new Set(raw.map(b=>['CLAV','CLBD','FWAV','INFO','ITAV','ITBD','OPAV','OPBD','OTHR','PRCD','VALU','XPCD'].includes(b?.balance_type)?b.balance_type:'UNKNOWN'))].sort();throw Error('BALANCE_TYPES:'+types.join(','));}throw e;}const observedAt=new Date().toISOString();
 const {asOf,balance}=selected;valid(civil(asOf)&&asOf>=day&&asOf<=today,'RANGE');
 const rows=await readRows(c,s,a,day,asOf,arg.metadata===true,arg.referenceGap===true&&arg.metadata===true&&arg.balanceMode==='available',arg.metadata===true&&arg.balanceMode==='available'?reconcileMode(arg):0,arg.matchVersion===1?1:0);
 return {key:a.key,institution:s.bank,accountName:a.label,currency:'EUR',...(a.accountKind?{accountKind:a.accountKind}:{}),from:day,asOf,balance,...rows,...(await withPending(c,s,a,arg)),...(arg.metadata===true?{metadataVersion:1}:{}),...(arg.balanceMode==='available'?{balanceKind:selected.kind,balanceType:selected.type,observedAt,...(selected.kind==='other'?{referenceDateKnown:selected.referenceDateKnown}:{})}:{})};
}
// Historical read does not call balances or return a balance at the requested end.
async function history(c,arg){
 const {s,a}=await accountSession(c,arg);
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date()),{from,to}=arg;
 valid(civil(from)&&civil(to)&&from>='0001-01-01'&&from<=to&&to<=today,'RANGE');
 const rows=await readRows(c,s,a,from,to,true,arg.referenceGap===true,reconcileMode(arg),arg.matchVersion===1?1:0);
 return {historyOnly:true,key:a.key,institution:s.bank,accountName:a.label,currency:'EUR',from,to,...rows,metadataVersion:1};
}
export class BankOwner {
 constructor(ctx,env){this.ctx=ctx;this.env=env;this.queue=Promise.resolve();}
 serialized(fn){const run=this.queue.then(fn,fn);this.queue=run.catch(()=>{});return run;}
 context(){return {env:this.env,db:this.ctx.storage,cb:www(this.env)+'/callback'};}
 async alarm(){return this.serialized(async()=>{const c=this.context();await pending(c);});}
 async fetch(req){const deadline=Date.now()+RPC_MS;return this.serialized(async()=>{const c={...this.context(),deadline},action=route(req,this.env);
 if(action==='callback'){let result={ok:false,appReturn:false};try{result=await callback(c,new URL(req.url).searchParams);}catch{}if(result.appReturn&&appOrigins.has(www(c.env)))return new Response(null,{status:303,headers:{...headers,Location:www(c.env)+appReturnPath}});return new Response(result.ok?'Retour reçu. Reviens dans Alfred pour terminer la connexion.':'Retour expiré, inconnu ou refusé. Retourne dans Alfred.',{status:result.ok?200:400,headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}});}
 if(!action||!await authenticated(req,this.env))return fail(401);
 try{valid(Date.now()<deadline,'TIMEOUT');const arg=await body(req);valid(Date.now()<deadline,'TIMEOUT');valid(arg&&typeof arg==='object'&&(arg.protocol===undefined||arg.protocol===2),'REQUEST');c.diagnostics=[2,3].includes(arg.reconcileVersion)&&multi(arg);let result;
 switch(action){case 'status':result=await status(c,arg);break;
 case 'finish':await finish(c,arg);result=await status(c,arg);break;
 case 'banks':{await production(c);const list=await banks(c);result={banks:list.map(x=>x.name).sort(),...(multi(arg)?{institutions:list.map(x=>({name:x.name,logo:bankLogo(x.logo)}))}:{})};break;}
 case 'begin':result=await begin(c,arg.bank,arg);break;
 case 'sync':result=await sync(c,arg);break;
 case 'history':result=await history(c,arg);break;
 case 'revoke':result=await revoke(c,arg);break;
 case 'cancel':{valid(multi(arg),'REQUEST');const pp=await pending(c);if(pp&&pp.p.bank===arg.institution){valid(!pp.p.code,'PENDING');if(pp.p.exchangeUnknown)valid(arg.acknowledgeUnknown===true,'SESSION_UNKNOWN');await save(c,pp.k,null);}result=await status(c,arg);break;}
 default:return fail(400);}
 return reply(result);
 }catch(e){let code=String(e?.message||'');if(/^BALANCE_TYPES:(?:[A-Z]+(?:,[A-Z]+)*)?$/.test(code))return reply({error:'BALANCE',balanceTypes:code.slice(14).split(',').filter(Boolean)},422);if(c.diagnostics&&code==='OBSERVATION_CRYPTO')return reply({error:code,phase:'transactions'},422);if(!/^(?:CONFIG|NOT_PRODUCTION|CALLBACK_MISSING|REVOKE_FIRST|BANK_LIMIT|PENDING|BANK|BANK_URL|SESSION|ACCOUNT_NOT_LINKED|ACCOUNT|NO_SESSION|SESSION_UNKNOWN|TIMEOUT|RANGE|BALANCE|PAGE|REFERENCE|VOLUME|PROVIDER_\d{3})$/.test(code))code='UNAVAILABLE';return reply({error:code,...(c.diagnostics&&['balances','transactions','sessions','banks','auth','application'].includes(c.phase)?{phase:c.phase}:{})},422);}
 });}
}
