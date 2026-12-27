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
 const add=(path,v)=>{if(Object.keys(out).length>=80||characters+path.length+String(v).length>4096)return;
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
const valid=(v,m='Incompatible')=>{if(!v)throw new Error(m)};
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');
const un64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const hash=async s=>b64(await crypto.subtle.digest('SHA-256',te.encode(s)));
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const uuid=/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const tokenRE=/^[a-zA-Z0-9_-]{43}$/;
const methods=new Set(['status','banks','begin','finish','sync','history','revoke']);
const headers={'Cache-Control':'no-store, private','Pragma':'no-cache','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"};
const reply=(s,code=200)=>Response.json(s,{status:code,headers});
const fail=(code)=>reply({error:code},code===401?401:400);
const strEQ=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;};
async function authenticated(r,e){const m=/^Bearer ([\w-]{43})$/.exec(r.headers.get('Authorization')||'');return !!m&&tokenRE.test(e.OWNER_TOKEN_HASH||'')&&strEQ(await hash(m[1]),e.OWNER_TOKEN_HASH);}
function www(e){const u=new URL(e.PUBLIC_ORIGIN);valid(u.protocol==='https:'&&u.href===u.origin+'/');return u.origin;}
function route(req,e){
 const u=new URL(req.url);if(u.origin!==www(e))return null;
 if(req.method==='GET'&&u.pathname==='/callback'&&req.url.length<=5000&&tokenRE.test(u.searchParams.get('state')||''))return 'callback';
 if(req.method==='POST'&&!u.search&&!req.headers.get('Origin')&&req.headers.get('Content-Type')?.startsWith('application/json')&&methods.has(u.pathname.slice(5))&&u.pathname.startsWith('/api/'))return u.pathname.slice(5);
 return null;
}
export default {async fetch(req,e){try{const a=route(req,e);if(!a)return new Response('Not found',{status:404,headers});if(a!=='callback'&&!(await authenticated(req,e)))return fail(401);return await e.OWNER.get(e.OWNER.idFromName('single-owner-v1')).fetch(req);}catch{return fail(400);}}};
async function body(req){const reader=req.body?.getReader();if(!reader)return {};let n=0,s='';const dec=new TextDecoder();while(true){const {value,done}=await reader.read();if(done)break;n+=value.length;if(n>2048){await reader.cancel();throw Error('REQUEST');}s+=dec.decode(value,{stream:true});}return JSON.parse(s+dec.decode());}
async function jwt(e){valid(uuid.test(e.EB_APP_ID),'CONFIG');const pem=e.EB_PRIVATE_KEY||'';valid(pem.includes('-----BEGIN PRIVATE KEY-----'),'CONFIG');const bits=pem.replace(/-----[^\n]+?-----/g,'').replace(/\s/g,'');const key=await crypto.subtle.importKey('pkcs8',un64(bits),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);const now=Math.floor(Date.now()/1000),part=v=>b64(te.encode(JSON.stringify(v)));const msg=part({alg:'RS256',typ:'JWT',kid:e.EB_APP_ID})+'.'+part({iss:'enablebanking.com',aud:'api.enablebanking.com',iat:now,exp:now+120});return msg+'.'+b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,te.encode(msg)));}
async function api(c,path,method='get',data){c.jwt??=await jwt(c.env);const res=await (c.transport||fetch)('https://api.enablebanking.com'+path,{method,headers:{Authorization:'Bearer '+c.jwt,Accept:'application/json','Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{}),redirect:'error',signal:AbortSignal.timeout(15000)});if(method==='delete'&&res.status===404)return null;valid(res.ok,'PROVIDER_'+res.status);return method==='delete'?null:res.json();}
async function aes(e){valid(tokenRE.test(e.STATE_KEY||''),'CONFIG');return crypto.subtle.importKey('raw',un64(e.STATE_KEY),'AES-GCM',false,['encrypt','decrypt']);}
async function load(c,k){const v=await c.db.get(k);if(!v)return null;return JSON.parse(td.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(v.iv),additionalData:te.encode(k)},await aes(c.env),un64(v.v))));}
async function save(c,k,value){if(!value){await c.db.delete(k);return;}const iv=crypto.getRandomValues(new Uint8Array(12));const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:te.encode(k)},await aes(c.env),te.encode(JSON.stringify(value)));await c.db.put(k,{iv:b64(iv),v:b64(data)});}
async function production(c){const a=await api(c,'/application');valid(a.kid===c.env.EB_APP_ID&&a.environment==='PRODUCTION'&&a.active===true&&a.services?.includes('AIS'),'NOT_PRODUCTION');valid(a.redirect_urls?.includes(c.cb),'CALLBACK_MISSING');}
async function banks(c){const v=await api(c,'/aspsps?country=FR&service=AIS&psu_type=personal');return v.aspsps.filter(a=>a.country==='FR'&&typeof a.name==='string'&&!a.sandbox&&!/mock|sandbox/i.test(a.name));}
async function begin(c,bank){valid(!await load(c,'session'),'REVOKE_FIRST');await production(c);const a=(await banks(c)).find(x=>x.name===bank);valid(a,'BANK');const sec=Math.min(86400,Number(a.maximum_consent_validity)||86400);valid(sec>600);const until=Date.now()+(sec-60)*1000,state=random();const r=await api(c,'/auth','post',{access:{valid_until:new Date(until).toISOString(),balances:true,transactions:true},aspsp:{name:a.name,country:'FR'},state,redirect_url:c.cb,psu_type:'personal'});valid(/^https:\/\/(?:auth|tilisy)\.enablebanking\.com\/ais\/[^\s\\#]+$/.test(r.url),'BANK_URL');const deadline=Date.now()+600000;await save(c,'pending',{stateHash:await hash(state),bank:a.name,deadline,until});await c.db.setAlarm(deadline+1000);return {url:r.url};}
async function callback(c,q){const p=await load(c,'pending');valid(p&&!p.code&&p.deadline>Date.now()&&strEQ(p.stateHash,await hash(q.get('state')||'')),'STATE');if(q.has('error')){await save(c,'pending',null);return false;}const code=q.get('code');valid(typeof code==='string'&&code.length>0&&code.length<2049,'CODE');delete p.stateHash;p.code=code;await save(c,'pending',p);return true;}
// Only coarse type, no proprietary product names or personal metadata.
export function bankAccountKind(v){return v==='SVGS'?'savings':v==='CACC'?'checking':'unknown';}
async function finish(c){const p=await load(c,'pending');if(!p||!p.code||p.deadline<=Date.now())return;valid(!await load(c,'session'),'REVOKE_FIRST');await save(c,'pending',null);const s=await api(c,'/sessions','post',{code:p.code});valid(uuid.test(s.session_id),'SESSION');const sn={id:s.session_id,until:0,bank:p.bank,accounts:[]};await save(c,'session',sn);valid(s.aspsp?.name===p.bank&&s.aspsp.country==='FR'&&s.psu_type!=='business','SESSION');sn.until=Math.min(p.until,Date.parse(s.access?.valid_until));valid(sn.until>Date.now(),'SESSION');const seen=new Set();for(const a of s.accounts||[]){if(a.currency!=='EUR'||!uuid.test(a.uid)||!a.identification_hash)continue;const key=await hash('FR|'+p.bank+'|'+a.identification_hash);valid(!seen.has(key),'ACCOUNT');seen.add(key);const suffix=String(a.account_id?.iban||'').slice(-4);sn.accounts.push({key,uid:a.uid,currency:'EUR',accountKind:bankAccountKind(a.cash_account_type),label:((a.name||'Compte en euros').slice(0,55))+(suffix?' · '+suffix:'')});}valid(sn.accounts.length&&sn.accounts.length<=18,'ACCOUNT');await save(c,'session',sn);}
async function status(c){const s=await load(c,'session');return s?{status:s.until>Date.now()?'active':'expired',institution:s.bank,until:s.until,accounts:s.accounts.map(({key,label,currency,accountKind})=>({key,label,currency,...(accountKind?{accountKind}:{})}))}:{status:'none',accounts:[]};}
function cents(b){valid(b?.currency==='EUR'&&typeof b.amount==='string'&&/^-?\d{1,12}(?:\.\d{1,2})?$/.test(b.amount),'AMOUNT');const [w,f='']=b.amount.replace('-','').split('.');return (b.amount.startsWith('-')?-1:1)*(Number(w)*100+Number(f.padEnd(2,'0')));}
const dateRe=/^\d{4}-\d{2}-\d{2}$/;
const aliases={ITAV:'ITAV',CLAV:'CLAV',ITBD:'ITBD',CLBD:'CLBD',InterimAvailable:'ITAV',interimAvailable:'ITAV',ClosingAvailable:'CLAV',closingAvailable:'CLAV',InterimBooked:'ITBD',interimBooked:'ITBD',ClosingBooked:'CLBD',closingBooked:'CLBD'};
const civil=d=>typeof d==='string'&&dateRe.test(d)&&!Number.isNaN(Date.parse(d))&&new Date(Date.parse(d)).toISOString().slice(0,10)===d;
const time=t=>typeof t==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(t)&&!Number.isNaN(Date.parse(t))?Date.parse(t):null;
// Available is deliberately not accounting balance. Never choose by the order of the provider response.
export function selectBankBalance(raw,today,preferAvailable){
 valid(Array.isArray(raw)&&raw.length<=128,'BALANCE');
 const eur=raw.filter(b=>b?.balance_amount?.currency==='EUR').map(b=>({...b,type:Object.hasOwn(aliases,b.balance_type)?aliases[b.balance_type]:null}));
 const available=eur.filter(b=>b.type==='ITAV'||b.type==='CLAV');
 const kind=preferAvailable&&available.length?'available':'booked';
 const candidates=kind==='available'?available:eur.filter(b=>b.type==='ITBD'||b.type==='CLBD');
 valid(candidates.length>0,'BALANCE');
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
 const priority=kind==='available'?['ITAV','CLAV']:['ITBD','CLBD'];
 const type=priority.find(t=>selected.some(x=>x.type===t));
 return {kind,type,asOf,balance:selected[0].value};
}

// A single complete bounded read. No synthetic data, retries or partial pages.
async function readRows(c,s,a,day,end,metadata){
 const path='/accounts/'+a.uid,rows=new Map(),seen=new Set();let cursor='';
 for(let i=0;i<35;i++){
  valid(s.until>Date.now(),'NO_SESSION');
  const q='?transaction_status=BOOK&date_from='+day+'&date_to='+end+(cursor?'&continuation_key='+encodeURIComponent(cursor):'');
  const p=await api(c,path+'/transactions'+q);valid(Array.isArray(p.transactions),'PAGE');
  for(const t of p.transactions){
   valid(typeof t.status==='string','ENTRY');if(t.status!=='BOOK')continue;
   valid(typeof t.entry_reference==='string'&&t.entry_reference.length&&t.entry_reference.length<=512,'REFERENCE');
   const date=t.booking_date,amt=cents(t.transaction_amount);
   valid(civil(date)&&date>=day&&date<=end&&amt>=0&&['CRDT','DBIT'].includes(t.credit_debit_indicator),'ENTRY');
   const id=await hash(a.key+'|'+t.entry_reference),counter=t.credit_debit_indicator==='DBIT'?t.creditor:t.debtor;
   const row={id,date,cents:amt*(t.credit_debit_indicator==='DBIT'?-1:1),label:String(t.remittance_information?.[0]||counter?.name||'Opération bancaire').slice(0,130),...(metadata?{metadata:classificationMetadata(t)}:{})};
   valid(!rows.has(id)||JSON.stringify(rows.get(id))===JSON.stringify(row),'REFERENCE');rows.set(id,row);valid(rows.size<=3000,'VOLUME');
  }
  cursor=p.continuation_key;if(!cursor)return [...rows.values()];
  valid(typeof cursor==='string'&&cursor.length<4096&&!seen.has(cursor),'PAGE');seen.add(cursor);
 }
 throw Error('VOLUME');
}
async function sync(c,arg){
 const s=await load(c,'session'),a=s?.accounts.find(x=>x.key===arg.key);valid(a&&s.until>Date.now(),'NO_SESSION');
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date()),day=arg.from||new Date(Date.parse(today)-29*864e5).toISOString().slice(0,10);
 valid(civil(day)&&day<=today&&Date.parse(day)>=Date.parse(today)-89*864e5,'RANGE');
 const path='/accounts/'+a.uid;valid(arg.balanceMode===undefined||arg.balanceMode==='available','BALANCE');
 const selected=selectBankBalance((await api(c,path+'/balances')).balances,today,arg.balanceMode==='available'),observedAt=new Date().toISOString();
 const {asOf,balance}=selected;valid(civil(asOf)&&asOf>=day&&asOf<=today,'RANGE');
 return {key:a.key,institution:s.bank,accountName:a.label,currency:'EUR',...(a.accountKind?{accountKind:a.accountKind}:{}),from:day,asOf,balance,entries:await readRows(c,s,a,day,asOf,arg.metadata===true),...(arg.metadata===true?{metadataVersion:1}:{}),...(arg.balanceMode==='available'?{balanceKind:selected.kind,balanceType:selected.type,observedAt}:{})};
}
// Historical read does not call balances or return a balance at the requested end.
async function history(c,arg){
 const s=await load(c,'session'),a=s?.accounts.find(x=>x.key===arg.key);valid(a&&s.until>Date.now(),'NO_SESSION');
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date()),{from,to}=arg;
 valid(civil(from)&&civil(to)&&from>='0001-01-01'&&from<=to&&to<=today,'RANGE');
 const entries=await readRows(c,s,a,from,to,true);
 return {historyOnly:true,key:a.key,institution:s.bank,accountName:a.label,currency:'EUR',from,to,entries,metadataVersion:1};
}
export class BankOwner {
 constructor(ctx,env){this.ctx=ctx;this.env=env;this.queue=Promise.resolve();}
 serialized(fn){const run=this.queue.then(fn,fn);this.queue=run.catch(()=>{});return run;}
 context(){return {env:this.env,db:this.ctx.storage,cb:www(this.env)+'/callback'};}
 async alarm(){return this.serialized(async()=>{const c=this.context(),p=await load(c,'pending');if(p&&p.deadline<=Date.now())await save(c,'pending',null);});}
 async fetch(req){return this.serialized(async()=>{const c=this.context(),action=route(req,this.env);
 if(action==='callback'){let ok=false;try{ok=await callback(c,new URL(req.url).searchParams);}catch{}return new Response(ok?'Retour reçu. Reviens dans Alfred et touche « Actualiser les comptes ».':'Retour expiré, inconnu ou refusé. Retourne dans Alfred.',{status:ok?200:400,headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}});}
 if(!action||!await authenticated(req,this.env))return fail(401);
 try{const arg=await body(req);let result;
 switch(action){case 'status':result=await status(c);break;case 'finish':await finish(c);result=await status(c);break;case 'banks':await production(c);result={banks:(await banks(c)).map(x=>x.name).sort()};break;case 'begin':result=await begin(c,arg.bank);break;case 'sync':result=await sync(c,arg);break;case 'history':result=await history(c,arg);break;case 'revoke':{const s=await load(c,'session');if(s)await api(c,'/sessions/'+s.id,'delete');await save(c,'session',null);await save(c,'pending',null);result=await status(c);break;}default:return fail(400);}
 return reply(result);
 }catch(e){let code=String(e?.message||'');if(!/^(?:CONFIG|NOT_PRODUCTION|CALLBACK_MISSING|REVOKE_FIRST|BANK|BANK_URL|SESSION|ACCOUNT|NO_SESSION|RANGE|BALANCE|PAGE|REFERENCE|VOLUME|PROVIDER_\d{3})$/.test(code))code='UNAVAILABLE';return reply({error:code},422);}
 });}
}
