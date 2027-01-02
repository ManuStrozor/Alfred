import { decryptEnvelope, encryptProposal, parisDay } from '../chatgpt-relay/site-v5/worker/index.js';
import { richRead, validateProposal, validateMaskedAliasProposal, validateBatchProposal, proposalToolName } from '../chatgpt-relay/site-v5/worker/rich.js';
import {relayRequest} from '../chatgpt-relay/worker.mjs';

const te = new TextEncoder();
const day = 86400000;
export const b64 = bytes => btoa(String.fromCharCode(...bytes)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
export function decode(s) {
  if(typeof s!=='string'||!/^[A-Za-z0-9_-]+$/.test(s)) throw Error('Encodage invalide.');
  return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),x=>x.charCodeAt(0));
}
export const random = n => b64(crypto.getRandomValues(new Uint8Array(n)));
export const hash = async s => new Uint8Array(await crypto.subtle.digest('SHA-256',te.encode(s)));
export const hex = bytes => Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
export const demand = (ok,msg='Requête invalide.') => { if(!ok) throw Error(msg); };
export const keyOK = s => typeof s==='string' && /^[A-Za-z0-9_-]{43}$/.test(s) && decode(s).length===32;
export const exact = (a,k) => a && typeof a==='object' && !Array.isArray(a) && Object.keys(a).length===k.length && k.every(x=>Object.hasOwn(a,x));
export function json(d,status=200,extra={}) {return new Response(JSON.stringify(d),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}});}
export async function bodyJSON(req,limit=16384) {
 if(Number(req.headers.get('content-length'))>limit||!req.body) throw Error('Requête invalide.');
 const reader=req.body.getReader(), chunks=[];let n=0;
 for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>limit){await reader.cancel();throw Error('Requête trop volumineuse.');}chunks.push(value);}
 const bytes=new Uint8Array(n);let i=0;for(const c of chunks){bytes.set(c,i);i+=c.length;}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
const pairRow=(db,owner)=>db.prepare('SELECT * FROM pairs WHERE owner=?').bind(owner).first();
async function kek(env) {
 demand(keyOK(env.PAIR_KEK) && env.PAIR_KEK!==env.ALFRED_RELAY_SECRET,'Configuration indisponible.');
 return crypto.subtle.importKey('raw',decode(env.PAIR_KEK),'AES-GCM',false,['encrypt','decrypt']);
}
const wrapAAD=(owner,pair)=>te.encode('alfred-mcp:pair-key:v1|'+owner+'|'+pair);
async function wrapKey(env,owner,pair,key){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:wrapAAD(owner,pair)},await kek(env),decode(key));
 return b64(iv)+'.'+b64(new Uint8Array(cipher));
}
async function withPlainKey(env,row){
 const [iv,cipher]=row.wrapped_key.split('.');
 const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv),additionalData:wrapAAD(row.owner,row.pair_id)},await kek(env),decode(cipher));
 return {pair_id:row.pair_id,aead_key:b64(new Uint8Array(raw)),pair_expiry_ms:row.pair_expiry,watermark_ms:row.watermark};
}
// The encrypted relay is now a local DO binding in this Worker. No network
// hop or service route on the public origin is needed. The same service token
// and constrained private request shape protect non-Android methods.
async function relay(env,op,body){
 demand(keyOK(env.ALFRED_RELAY_SECRET)&&env.RELAY,'Relais indisponible.');
 const r=await relayRequest(new Request('https://relay.internal/v1/'+op,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json','Authorization':'Bearer '+env.ALFRED_RELAY_SECRET},body:JSON.stringify(body),signal:AbortSignal.timeout(8000)}),env,'service');
 if(r.status===404&&['read','revoke'].includes(op))return null;
 demand(r.ok,'Relais indisponible.');let d=await r.json();demand(d?.ok===true,'Relais indisponible.');return d;
}
export async function directState(env,owner,now=Date.now()){
 let row=await pairRow(env.DB,owner);if(!row)return {row:null,status:null};
 if(now>=row.pair_expiry)return {row,status:null};
 const s=await relay(env,'read',{pair:row.pair_id});
 const current=await pairRow(env.DB,owner);
 demand(current?.pair_id===row.pair_id,'Association modifiée.');
 row=current;
 demand(s&&Number.isSafeInteger(s.last)&&s.last>=row.watermark&&s.last<=now+300000&&s.pair_expiry===row.pair_expiry,'État du relais indisponible.');
 await env.DB.prepare('UPDATE pairs SET watermark=MAX(watermark,?) WHERE owner=? AND pair_id=?').bind(s.last,owner,row.pair_id).run();
 row.watermark=Math.max(row.watermark,s.last);
 return {row,status:s};
}
async function assertCurrent(env,row){
 const current=await pairRow(env.DB,row.owner);
 demand(current?.pair_id===row.pair_id&&current.wrapped_key===row.wrapped_key,'Association modifiée.');
}
// The device permit is checked both before and after the asynchronous relay call.
function deviceGuard(permit,owner,now){
 return permit?{where:'EXISTS(SELECT 1 FROM device_owner WHERE singleton=1 AND owner=? AND token_hash=? AND epoch=? AND expires>? AND authorized_epoch=epoch)',data:[owner,permit.tokenHash,permit.epoch,now]}:{where:'1=1',data:[]};
}
export function retirePairs(env,owner=null,guard={where:'1=1',data:[]}){
 const filter=(owner===null?'1=1':'owner=?')+' AND '+guard.where;
 const args=[...(owner===null?[]:[owner]),...guard.data];
 return [
  env.DB.prepare('INSERT OR IGNORE INTO revoked_pairs(pair_id,owner,pair_expiry) SELECT pair_id,owner,pair_expiry FROM pairs WHERE '+filter).bind(...args),
  env.DB.prepare('DELETE FROM pairs WHERE '+filter).bind(...args)
 ];
}
export async function retryRevokedPairs(env,owner=null,now=Date.now()){
 const {results}=await env.DB.prepare('SELECT * FROM revoked_pairs'+(owner===null?'':' WHERE owner=?')+' ORDER BY pair_expiry LIMIT 12').bind(...(owner===null?[]:[owner])).all();
 let confirmed=true;
 for(const row of results){
  try{
   if(now<row.pair_expiry)await relay(env,'revoke',{pair:row.pair_id});
   await env.DB.prepare('DELETE FROM revoked_pairs WHERE pair_id=?').bind(row.pair_id).run();
  }catch{confirmed=false;}
 }
 const pending=await env.DB.prepare('SELECT COUNT(*) AS n FROM revoked_pairs'+(owner===null?'':' WHERE owner=?')).bind(...(owner===null?[]:[owner])).first();
 return confirmed&&pending.n===0;
}
export async function createPair(env,owner,now=Date.now(),permit=null) {
 const pair=random(16),claim=random(32),key=random(32),before=deviceGuard(permit,owner,now);
 const result=await env.DB.prepare('INSERT OR IGNORE INTO pairs(owner,pair_id,wrapped_key,claim_expiry,pair_expiry) SELECT ?,?,?,?,? WHERE '+before.where).bind(owner,pair,await wrapKey(env,owner,pair,key),now+600000,now+90*day,...before.data).run();
 if(result.meta?.changes!==1)return null;
 try{
  const d=await relay(env,'create',{pair,claim_hash:hex(await hash(claim))});
  demand(Number.isSafeInteger(d.claim_expiry)&&Number.isSafeInteger(d.pair_expiry)&&d.claim_expiry>now&&d.claim_expiry<=now+610000&&d.pair_expiry>d.claim_expiry&&d.pair_expiry<=now+91*day,'Expiration invalide.');
  const after=deviceGuard(permit,owner,Date.now());
  const changed=await env.DB.prepare('UPDATE pairs SET claim_expiry=?,pair_expiry=? WHERE owner=? AND pair_id=? AND '+after.where).bind(d.claim_expiry,d.pair_expiry,owner,pair,...after.data).run();
  demand(changed.meta?.changes===1,'Association modifiée.');
  const code='ALFRED2.'+pair+'.'+claim+'.'+key;
  return {code:code+'.'+b64((await hash(code)).slice(0,16)),expire_le:new Date(d.claim_expiry).toISOString()};
 }catch{
  // Keep a keyless tombstone also when relay creation completed but the response/permit was lost.
  await env.DB.batch([
   env.DB.prepare('INSERT OR IGNORE INTO revoked_pairs(pair_id,owner,pair_expiry) VALUES (?,?,?)').bind(pair,owner,now+91*day),
   env.DB.prepare('DELETE FROM pairs WHERE owner=? AND pair_id=?').bind(owner,pair)
  ]);
  await retryRevokedPairs(env,owner);
  throw Error('Association indisponible.');
 }
}
export async function revokePair(env,owner,permit=null){
 const guard=permit?{where:'EXISTS(SELECT 1 FROM device_owner WHERE singleton=1 AND owner=? AND token_hash=? AND epoch=? AND expires>?)',data:[owner,permit.tokenHash,permit.epoch,Date.now()]}:{where:'1=1',data:[]};
 // Destroy decrypt capability first, including if relay is temporarily unreachable.
 // Keep only pair ID/expiry until remote deletion is confirmed, even across a lost HTTP response.
 await env.DB.batch(retirePairs(env,owner,guard));
 const revoked=await retryRevokedPairs(env,owner);
 return {supprime:true,relais_revoque:revoked};
}
export async function pairStatus(env,owner){
 const {row,status}=await directState(env,owner);
 return {association:!row?'absente':status?.paired&&!status.revoked?'active':status?.revoked||!status||Date.now()>=row.claim_expiry?'expirée':'à terminer'};
}
async function readSnapshot(env,owner,state,now){
 const {row,status}=state??await directState(env,owner,now);
 demand(row&&status?.paired&&!status.revoked&&status.envelope?.v===2&&Number.isSafeInteger(status.expires)&&status.expires>now&&status.expires<=row.pair_expiry&&status.envelope.generated===status.last,'Aucun instantané complet valide. Publie-le volontairement depuis Alfred Android.');
 const plaintextRow=await withPlainKey(env,row);
 const payload=await decryptEnvelope(plaintextRow,status.envelope,now);
 demand(payload.schema_version===2,'Instantané complet requis.');
 await assertCurrent(env,row);
 return {payload,row,status,plaintextRow};
}
export async function callTool(env,owner,name,args,now=Date.now()){
 demand(args&&typeof args==='object'&&!Array.isArray(args),'Arguments invalides.');
 const state=await directState(env,owner,now);
 if(name==='etat_modification'){
  demand(exact(args,[])&&state.row&&state.status?.paired&&!state.status.revoked,'Association active requise.');
  return {en_attente:state.status.command??null,dernier_resultat:state.status.receipt??null,historique_recus:state.status.receipts??[],message:'expired, superseded ou unknown ne confirme pas une modification locale. Vérifie Alfred.'};
 }
 const {payload:p,row,status,plaintextRow}=await readSnapshot(env,owner,state,now);
 if(proposalToolName(name)){
  demand(p.jour_budget===parisDay(now)&&Date.parse(p.genere_le)===status.last,'Republie l’instantané complet aujourd’hui.');
  const batch=name==='proposer_modifications';
  if(batch)validateBatchProposal(args,p);else{validateProposal(args,p);validateMaskedAliasProposal(args,p);}
  const command=await encryptProposal(plaintextRow,status.last,batch?{publication:args.publication,action:'classer_operations',items:args.items}:args,now);
  await assertCurrent(env,row);
  await relay(env,'propose',{pair:row.pair_id,command});
  return {id:command.id,...(batch?{count:command.count}:{}),statut:'à confirmer dans Alfred',expire_le:new Date(command.expires).toISOString(),message:'Aucune modification appliquée. Vérifie la demande dans Alfred Android.'};
 }
 const aliases={consulter_budget:'consulter_budget_importe',expliquer_donut:'expliquer_donut_importe'};
 const age=Math.max(0,Math.floor((now-Date.parse(p.genere_le))/60000));
 return richRead(aliases[name]??name,args,p,{mode:'instantane_publie',origine:'Instantané publié volontairement depuis Alfred Android ; aucune vérification bancaire.',lecture_seule:true,aucune_connexion_bancaire:true,anciennete_minutes:age,instantane_ancien:parisDay(now)!==p.jour_budget||age>=60,date_de_reference:p.jour_budget,genere_le:p.genere_le,stocke_le:new Date(status.stored??status.last).toISOString(),expire_le:new Date(status.expires).toISOString(),jour_budget:p.jour_budget,capabilities:p.capabilities??[],message_fraicheur:'Valeurs datées, pas une mesure en temps réel.'},{maskedAliases:true});
}
export async function purgeData(env,now=Date.now()){
 await env.DB.batch([
  env.DB.prepare('DELETE FROM pairs WHERE pair_expiry<=?').bind(now),
  env.DB.prepare('DELETE FROM login_transactions WHERE expires<=?').bind(now),
  env.DB.prepare('DELETE FROM web_sessions WHERE expires<=?').bind(now)
 ]);
}
