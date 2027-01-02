import {validateRich,validateProposal,richTools,richRead,readTools,MAX_BATCH_CIPHERTEXT,BatchProposalError} from "./rich.js";
/** The bridge accepts one explicitly exported aggregate. No names, identifiers,
 * transaction or pocket-level records, account balances, credentials, or writes. */
const SITE_ORIGIN="https://alfred-demo-budget-mcp.levelstrawberry4.chatgpt.site";
const MAX_EXPORT_BYTES=16384;
const MAX_CENTS=1000000000000;
const DAY_MS=86400000;
const RULES=["Besoins","Envies","Épargne","Dette","À classer","Reste"];
const RHYTHMS=["Déficit","Très rapide","Rapide","Soutenu","Équilibré","Économe"];
const COMFORTS=["Tempête","Pluie","Nuageux","Éclaircies","Soleil","Grand soleil"];
const SNAP_KEYS=["schema_version","devise","genere_le","jour_budget","cycle","disponible_centimes","reserves_centimes","depensees_centimes","total_donut_centimes","jours_restants","marge_journaliere_centimes","rythme_unite","rythme","confort","repartition"];
function exactKeys(v, keys) {
  return v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
}
function requireValid(condition,message="Format de l’instantané invalide.") {
  if(!condition)throw Error(message);
}
function civilDate(value) {
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const n=Date.parse(value+"T00:00:00.000Z");
  return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===value;
}
export function parisDay(ms) {
  const values=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));
  return values.year+"-"+values.month+"-"+values.day;
}
function signedCents(v) {return Number.isSafeInteger(v)&&Math.abs(v)<=MAX_CENTS;}
function positiveCents(v) {return signedCents(v)&&v>=0;}
export function validateSnapshot(s,now=Date.now(),{allowMissingRepartition=false}={}) {
  requireValid(exactKeys(s,SNAP_KEYS),"Format inattendu : seules les données budgétaires agrégées de la version 1 sont autorisées.");
  requireValid(s.schema_version===1&&s.devise==="EUR","Version ou devise non prise en charge.");
  const timestamp=typeof s.genere_le==="string"?Date.parse(s.genere_le):NaN;
  requireValid(Number.isFinite(timestamp)&&new Date(timestamp).toISOString()===s.genere_le,"Date de génération invalide (ISO UTC attendue).");
  requireValid(timestamp>now-DAY_MS&&timestamp<=now+300000,"Instantané trop ancien ou daté dans le futur ; exporte-le de nouveau depuis Alfred.");
  requireValid(civilDate(s.jour_budget)&&parisDay(timestamp)===s.jour_budget&&parisDay(now)===s.jour_budget,"Jour budgétaire périmé ; exporte-le de nouveau depuis Alfred.");
  requireValid(exactKeys(s.cycle,["debut","fin_exclue","mois","estime"])&&civilDate(s.cycle.debut)&&civilDate(s.cycle.fin_exclue)&&typeof s.cycle.mois==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(s.cycle.mois)&&typeof s.cycle.estime==="boolean","Cycle budgétaire invalide.");
  requireValid(s.cycle.debut<=s.jour_budget&&s.jour_budget<s.cycle.fin_exclue,"Le jour budgétaire doit appartenir au cycle exporté.");
  const cycleDays=(Date.parse(s.cycle.fin_exclue)-Date.parse(s.cycle.debut))/DAY_MS,remainingDays=(Date.parse(s.cycle.fin_exclue)-Date.parse(s.jour_budget))/DAY_MS;
  requireValid(Number.isInteger(cycleDays)&&cycleDays>0&&cycleDays<=366&&Number.isInteger(s.jours_restants)&&s.jours_restants===remainingDays&&remainingDays>0,"Durée du cycle ou nombre de jours restants invalide.");
  requireValid(signedCents(s.disponible_centimes)&&positiveCents(s.reserves_centimes)&&positiveCents(s.depensees_centimes)&&positiveCents(s.total_donut_centimes)&&signedCents(s.marge_journaliere_centimes),"Montants invalides : entiers en centimes EUR attendus.");
  requireValid(s.marge_journaliere_centimes===Math.floor(s.disponible_centimes/s.jours_restants),"Marge journalière incohérente.");
  requireValid(s.rythme_unite==="day"||s.rythme_unite==="week","Unité du rythme invalide.");
  requireValid(s.rythme===null||RHYTHMS.includes(s.rythme),"Indicateur de rythme invalide.");
  requireValid(s.confort===null||COMFORTS.includes(s.confort),"Indicateur de confort invalide.");
  // The only non-legacy form is the budget nested in an authenticated rich
  // scope which explicitly withholds the Cycles / répartition family. All
  // independent budget fields above and the aggregate total still validate.
  if(allowMissingRepartition===true&&s.repartition===null){
    requireValid(s.total_donut_centimes===s.reserves_centimes+s.depensees_centimes+Math.max(0,s.disponible_centimes),"Totaux du donut incohérents.");
    return s;
  }
  requireValid(Array.isArray(s.repartition)&&s.repartition.length>=5&&s.repartition.length<=6,"Répartition invalide.");
  let sumReserve=0,sumSpent=0;const seen=new Set();
  for(const item of s.repartition){
    requireValid(exactKeys(item,["regle","centimes","reserves_centimes","depensees_centimes"])&&RULES.includes(item.regle)&&!seen.has(item.regle)&&signedCents(item.centimes)&&positiveCents(item.reserves_centimes)&&positiveCents(item.depensees_centimes),"Segment du donut invalide ou dupliqué.");
    seen.add(item.regle);
    if(item.regle==="Reste"){
      requireValid(item.centimes===s.disponible_centimes&&item.reserves_centimes===0&&item.depensees_centimes===0,"Segment Reste incohérent.");
    }else{
      requireValid(item.centimes===item.reserves_centimes+item.depensees_centimes,"Segment du donut incohérent.");
      sumReserve+=item.reserves_centimes;sumSpent+=item.depensees_centimes;
    }
  }
  requireValid(RULES.filter(r=>r!=="À classer").every(r=>seen.has(r)),"Une règle du donut est manquante.");
  requireValid(sumReserve===s.reserves_centimes&&sumSpent===s.depensees_centimes&&s.total_donut_centimes===sumReserve+sumSpent+Math.max(0,s.disponible_centimes),"Totaux du donut incohérents.");
  return s; // all keys and primitive values including enums checked; no free text
}
function nextParisDay(now) {
  const d=parisDay(now);let low=now,high=now+30*3600000;
  while(high-low>1){const mid=Math.floor((high+low)/2);if(parisDay(mid)===d)low=mid;else high=mid;}
  return high;
}
function ownerId(request) {
  // Sites dispatch authenticates callers and injects its scoped identity. Reject
  // service access without identity; no user-controlled ID or bypass token.
  const owner=request.headers.get("oai-authenticated-user-id");
  if(!owner||owner.length>256||/[\u0000-\u0020\u007f]/.test(owner))return null;
  return owner;
}
async function boundedJSON(request,limit=MAX_EXPORT_BYTES){
  if(Number(request.headers.get("content-length"))>limit)throw Error("Fichier trop volumineux.");
  if(!request.body)throw Error("Corps JSON manquant.");
  const reader=request.body.getReader(), chunks=[];let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();throw Error("Fichier trop volumineux.");}chunks.push(value);}
  let bytes=new Uint8Array(size),offset=0;for(const value of chunks){bytes.set(value,offset);offset+=value.length;}
  try{return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));}catch{throw Error("JSON invalide.");}
}
async function loadStored(db,owner,now=Date.now()){
  const today=parisDay(now);
  await db.prepare("DELETE FROM alfred_snapshots WHERE owner_id=? AND (expires_at_ms<=? OR budget_day<>?)").bind(owner,now,today).run();
  const record=await db.prepare("SELECT payload_json,stored_at_ms,expires_at_ms FROM alfred_snapshots WHERE owner_id=? AND expires_at_ms>? AND budget_day=?").bind(owner,now,today).first();
  if(!record)return null;
  let payload;try{payload=validateSnapshot(JSON.parse(record.payload_json),now);}catch{return null;}
  return {payload,stocke_le:new Date(record.stored_at_ms).toISOString(),expire_le:new Date(record.expires_at_ms).toISOString()};
}
async function replaceStored(db,owner,snapshot,now=Date.now()){
  const s=validateSnapshot(snapshot,now),generated=Date.parse(s.genere_le);
  const expiry=Math.min(generated+DAY_MS,now+DAY_MS,nextParisDay(now));
  requireValid(expiry>now,"Instantané périmé.");
  const result=await db.prepare("INSERT INTO alfred_snapshots(owner_id,payload_json,generated_at_ms,stored_at_ms,expires_at_ms,budget_day) VALUES(?,?,?,?,?,?) ON CONFLICT(owner_id) DO UPDATE SET payload_json=excluded.payload_json, generated_at_ms=excluded.generated_at_ms, stored_at_ms=excluded.stored_at_ms, expires_at_ms=excluded.expires_at_ms, budget_day=excluded.budget_day WHERE excluded.generated_at_ms>=alfred_snapshots.generated_at_ms").bind(owner,JSON.stringify(s),generated,now,expiry,s.jour_budget).run();
  requireValid(result.meta?.changes===1,"Un instantané plus récent existe déjà.");
  return {payload:s,stocke_le:new Date(now).toISOString(),expire_le:new Date(expiry).toISOString()};
}
// Direct publication: the private Site alone sees the AEAD key and owner identity.
// The relay receives a separate claim credential and ciphertext; no raw budget.
const RELAY_ORIGIN="https://alfred-chatgpt-relay.manustrozor.workers.dev";
const pairIdOK=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{22}$/.test(s);
const keyOK=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{43}$/.test(s);
function directEnabled(env){return keyOK(env?.ALFRED_RELAY_SECRET);}
function base64url(bytes){return btoa(Array.from(bytes,x=>String.fromCharCode(x)).join("")).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");}
function unpack64(s){if(typeof s!=="string"||!/^[A-Za-z0-9_-]+$/.test(s))throw Error("Encodage invalide.");const b=atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"="));return Uint8Array.from(b,c=>c.charCodeAt(0));}
function random64(n){return base64url(crypto.getRandomValues(new Uint8Array(n)));}
async function hexHash(s){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,"0")).join("");}
async function relayCall(env,op,body){
 if(!directEnabled(env))throw Error("Publication directe non configurée.");
 const r=await fetch(RELAY_ORIGIN+"/v1/"+op,{method:"POST",redirect:"error",cache:"no-store",headers:{"Content-Type":"application/json","Authorization":"Bearer "+env.ALFRED_RELAY_SECRET},body:JSON.stringify(body),signal:AbortSignal.timeout(8000)});
 if(r.status===404&&op==="read")return null;
 if(!r.ok)throw Error("Relais indisponible.");
 const d=await r.json();if(!d||d.ok!==true)throw Error("Relais indisponible.");return d;
}
const pairRow=(db,owner)=>db.prepare("SELECT pair_id,aead_key,claim_expiry_ms,pair_expiry_ms,watermark_ms FROM alfred_direct_pairs WHERE owner_id=?").bind(owner).first();
export async function decryptEnvelope(row,envlp,now){
 requireValid(exactKeys(envlp,["v","pair","generated","day","nonce","ciphertext"])&&[1,2].includes(envlp.v)&&envlp.pair===row.pair_id&&Number.isSafeInteger(envlp.generated)&&envlp.generated<=now+300000&&envlp.day===parisDay(envlp.generated)&&(envlp.v===2||envlp.day===parisDay(now))&&envlp.generated>=row.watermark_ms,"Instantané direct périmé.");
 const iv=unpack64(envlp.nonce),cipher=unpack64(envlp.ciphertext);
 requireValid(iv.length===12&&cipher.length>=17&&cipher.length<=(envlp.v===2?65536:MAX_EXPORT_BYTES)+16&&keyOK(row.aead_key),"Enveloppe chiffrée invalide.");
 const key=await crypto.subtle.importKey("raw",unpack64(row.aead_key),"AES-GCM",false,["decrypt"]);
 const aad=new TextEncoder().encode("ALFRED"+envlp.v+"|"+envlp.pair+"|"+envlp.generated+"|"+envlp.day);
 const plaintext=await crypto.subtle.decrypt({name:"AES-GCM",iv,additionalData:aad,tagLength:128},key,cipher);
 const parsed=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(plaintext));
 const payload=envlp.v===2?validateRich(parsed,{parisDay,validateSnapshot}):validateSnapshot(parsed,now);
 requireValid(Date.parse(payload.genere_le)===envlp.generated&&payload.jour_budget===envlp.day,"Métadonnées chiffrées incohérentes.");
 return payload;
}
async function directState(env,owner,now){
 // When the relay isn't configured, retain exact manual behavior from Site v3.
 const row=await pairRow(env.DB,owner);if(!row)return {row:null,status:null};
 if(now>=row.pair_expiry_ms){
  // The relay already expires its ciphertext. Remove the now-useless Site
  // key at the next authorised access but keep the watermark/tombstone.
  row.watermark_ms=Math.max(row.watermark_ms,row.pair_expiry_ms);
  await env.DB.prepare("UPDATE alfred_direct_pairs SET aead_key='',watermark_ms=MAX(watermark_ms,?) WHERE owner_id=? AND pair_id=?").bind(row.watermark_ms,owner,row.pair_id).run();
  row.aead_key='';return {row,status:null};
 }
 if(!directEnabled(env))throw Error("Relais indisponible.");
 const status=await relayCall(env,"read",{pair:row.pair_id});
 // Never permit stale direct data after a concurrent revoke or re-pair.
 const current=await pairRow(env.DB,owner);requireValid(current?.pair_id===row.pair_id,"Association modifiée, recommence.");
 if(!status)throw Error("État du relais indisponible.");
 if(status){
  requireValid(Number.isSafeInteger(status.last)&&status.last>=0&&status.last<=now+300000&&status.pair_expiry===row.pair_expiry_ms,"État du relais invalide.");
  if(status.last<row.watermark_ms)throw Error("État du relais incohérent.");
  await env.DB.prepare("UPDATE alfred_direct_pairs SET watermark_ms=MAX(watermark_ms,?) WHERE owner_id=? AND pair_id=?").bind(status.last,owner,row.pair_id).run();
  row.watermark_ms=Math.max(row.watermark_ms,status.last);
 }
 return {row,status};
}
async function loadEffective(env,owner,now=Date.now()){
 const manual=await loadStored(env.DB,owner,now),{row,status}=await directState(env,owner,now);
 if(!row)return manual;
 const manualGeneration=manual?Date.parse(manual.payload.genere_le):0;
 const water=row.watermark_ms;
 // A failed/expired/revoked newer direct publication may not resurrect an older file.
 if(manual&&manualGeneration>water)return manual;
 if(!status?.envelope||status.revoked||!status.paired||!Number.isSafeInteger(status.expires)||status.expires<=now||status.envelope.generated!==status.last)return null;
 const payload=await decryptEnvelope(row,status.envelope,now);
 requireValid(status.expires<=(payload.schema_version===2?row.pair_expiry_ms:Math.min(Date.parse(payload.genere_le)+DAY_MS,nextParisDay(now))),"Expiration du relais invalide.");
 return {payload,stocke_le:new Date(status.stored??Date.parse(payload.genere_le)).toISOString(),expire_le:new Date(status.expires).toISOString(),direct:true};
}
async function revokePair(env,owner,{deleteManual=false}={}){
 const row=await pairRow(env.DB,owner);let relayRevoked=true;
 if(row){
  // The owner's private Site must be able to remove access even if the relay
  // is unavailable. In doubt, suppress older manual data, destroy local key,
  // and accurately report that remote ciphertext deletion was not confirmed.
  let cutoff=row.watermark_ms;
  try{
   if(Date.now()<row.pair_expiry_ms){
    const current=await relayCall(env,"read",{pair:row.pair_id});
    if(current){const revoked=await relayCall(env,"revoke",{pair:row.pair_id});cutoff=Math.max(cutoff,current.last,revoked.last);}
    else{relayRevoked=false;cutoff=Math.max(cutoff,Date.now()+300000);}
   }else cutoff=Math.max(cutoff,row.pair_expiry_ms);
  }catch{relayRevoked=false;cutoff=Math.max(cutoff,Date.now()+300000);}
  await env.DB.prepare("DELETE FROM alfred_snapshots WHERE owner_id=? AND generated_at_ms<=?").bind(owner,cutoff).run();
  await env.DB.prepare("DELETE FROM alfred_direct_pairs WHERE owner_id=? AND pair_id=?").bind(owner,row.pair_id).run();
 }
 if(deleteManual)await env.DB.prepare("DELETE FROM alfred_snapshots WHERE owner_id=?").bind(owner).run();
 return relayRevoked;
}
async function directAPI(request,env){
 const owner=ownerId(request);
 if(!owner)return json({message:"Connecte-toi au Site privé avec ton compte ChatGPT."},401);
 if(!env?.DB)return json({message:"Stockage indisponible."},503);
 const method=request.method,now=Date.now();
 if(method!=="GET"&&(request.headers.get("Origin")!==SITE_ORIGIN||request.headers.get("X-Alfred-Import")!=="1"))return json({message:"Action explicite requise depuis le Site."},403);
 try{
  if(method==="GET"){
   const row=await pairRow(env.DB,owner);
   if(!row&&!directEnabled(env))return json({configure:false,message:"Publication directe pas encore configurée."});
   try{
    const {row:current,status}=await directState(env,owner,now);
    return json({configure:true,association:!current?"absente":status?.paired?"active":status?.revoked||!status||now>=current.claim_expiry_ms?"expirée":"à terminer"});
   }catch{return json({configure:true,association:"indisponible"});}
  }
  if(method==="DELETE"){const relayRevoked=await revokePair(env,owner);return json({supprime:true,relais_revoque:relayRevoked});}
  if(method==="POST"){
   if(!directEnabled(env))return json({message:"Publication directe pas encore configurée."},503);
   const b=await boundedJSON(request,1024);if(!exactKeys(b,["consentement"])||b.consentement!==true)return json({message:"Confirmation explicite requise."},400);
   const old=await pairRow(env.DB,owner);if(old)return json({message:"Retire d’abord l’association précédente."},409);
   const pair=random64(16),claim=random64(32),key=random64(32);
   // Create a local provisional row first to serialize competing pairing attempts.
   const inserted=await env.DB.prepare("INSERT OR IGNORE INTO alfred_direct_pairs(owner_id,pair_id,aead_key,claim_expiry_ms,pair_expiry_ms) VALUES(?,?,?,?,?)").bind(owner,pair,key,now+600000,now+90*DAY_MS).run();
   if(inserted.meta?.changes!==1)return json({message:"Une association existe déjà."},409);
   try{
    const reply=await relayCall(env,"create",{pair,claim_hash:await hexHash(claim)});
    requireValid(Number.isSafeInteger(reply.claim_expiry)&&Number.isSafeInteger(reply.pair_expiry)&&reply.claim_expiry>now&&reply.pair_expiry>reply.claim_expiry);
    const changed=await env.DB.prepare("UPDATE alfred_direct_pairs SET claim_expiry_ms=?,pair_expiry_ms=? WHERE owner_id=? AND pair_id=?").bind(reply.claim_expiry,reply.pair_expiry,owner,pair).run();
    requireValid(changed.meta?.changes===1,"Association modifiée.");
    // The third credential is the independent encryption key, never sent to relay.
    const code="ALFRED1."+pair+"."+claim+"."+key;
    const checksum=base64url(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(code))).slice(0,16));
    return json({code:code+"."+checksum,expire_le:new Date(reply.claim_expiry).toISOString()},201);
   }catch(e){try{await relayCall(env,"revoke",{pair});}catch{}await env.DB.prepare("DELETE FROM alfred_direct_pairs WHERE owner_id=? AND pair_id=?").bind(owner,pair).run();throw e;}
  }
  return new Response(null,{status:405,headers:{Allow:"GET, POST, DELETE","Cache-Control":"no-store"}});
 }catch{return json({message:"Association indisponible. Réessaye plus tard."},503);}
}

const importedMetadata={mode:"instantane_importe",origine:"Résumé fourni manuellement depuis Alfred ; aucune vérification bancaire.",compte:"Compte sélectionné",lecture_seule:true,aucune_connexion_bancaire:true};
async function snapshotAPI(request,env){
  const owner=ownerId(request);
  if(!owner)return json({message:"Connecte-toi au Site privé avec ton compte ChatGPT."},401);
  if(!env?.DB)return json({message:"Stockage indisponible."},503);
  const now=Date.now(),method=request.method;
  if(method==="POST"||method==="DELETE"){
    if(request.headers.get("Origin")!==SITE_ORIGIN)return json({message:"Origine de requête interdite."},403);
    if(request.headers.get("X-Alfred-Import")!=="1")return json({message:"Action explicite requise depuis le Site."},403);
  }
  try{
    if(method==="GET")return json({instantane:await loadEffective(env,owner,now)});
    if(method==="DELETE"){const relayRevoked=await revokePair(env,owner,{deleteManual:true});return json({supprime:true,relais_revoque:relayRevoked});}
    if(method==="POST"){
      let body;try{body=await boundedJSON(request);}catch(e){return json({message:e.message},400);}
      if(!exactKeys(body,["consentement","instantane"])||body.consentement!==true)return json({message:"Confirmation explicite de l’import requise."},400);
      try{validateSnapshot(body.instantane,now);}catch(e){return json({message:e.message},400);}
      try{const direct=await directState(env,owner,now);if(direct.row&&Date.parse(body.instantane.genere_le)<=direct.row.watermark_ms)return json({message:"Un instantané direct plus récent existe ou a été retiré."},409);return json({instantane:await replaceStored(env.DB,owner,body.instantane,now)},201);}
      catch(e){if(e.message==="Un instantané plus récent existe déjà.")return json({message:e.message},409);throw e;}
    }
    return new Response(null,{status:405,headers:{Allow:"GET, POST, DELETE","Cache-Control":"no-store"}});
  }catch{return json({message:"Stockage indisponible. Réessaye plus tard."},503);}
}
async function importedTool(name,args,request,env){
  const owner=ownerId(request);
  if(!owner)throw Error("Identité ChatGPT manquante ; reconnecte le plugin au Site privé.");
  if(!env?.DB)throw Error("Stockage indisponible.");
  let record;try{record=await loadEffective(env,owner);}catch{throw Error("Stockage indisponible.");}
  if(!record)throw Error("Aucun instantané importé en cours de validité. Dans Alfred Android, ouvre Menu → Organisation → Connexion ChatGPT, publie le compte ou exporte puis importe et confirme le fichier sur le Site privé Alfred : https://alfred-demo-budget-mcp.levelstrawberry4.chatgpt.site. Aucun montant ne peut être fourni sans cet import.");
  const {payload:p,stocke_le,expire_le}=record;
  const age=Math.max(0,Math.floor((Date.now()-Date.parse(p.genere_le))/60000));
  const meta={...importedMetadata,anciennete_minutes:age,instantane_ancien:parisDay(Date.now())!==p.jour_budget||age>=60,date_de_reference:p.jour_budget,...(record.direct?{mode:"instantane_publie",origine:"Résumé chiffré publié volontairement depuis Alfred ; aucune vérification bancaire."}:{}),genere_le:p.genere_le,stocke_le,expire_le,jour_budget:p.jour_budget,...(p.cycle?{cycle:p.cycle}:{}),message_fraicheur:"Les valeurs et jours restants sont ceux de la publication, pas une mesure en temps réel."};
  if(p.schema_version===2)return richRead(name,args,p,meta);
  if(name==="consulter_budget_importe"&&exactKeys(args,[]))return {...meta,disponible_centimes:p.disponible_centimes,disponible_eur:p.disponible_centimes/100,reserves_centimes:p.reserves_centimes,depensees_centimes:p.depensees_centimes,jours_restants:p.jours_restants,marge_journaliere_centimes:p.marge_journaliere_centimes,rythme_maximum_eur_jour:p.marge_journaliere_centimes/100,rythme_unite:p.rythme_unite,rythme:p.rythme,confort:p.confort};
  if(name==="expliquer_donut_importe"&&exactKeys(args,[]))return {...meta,total_donut_centimes:p.total_donut_centimes,disponible_centimes:p.disponible_centimes,repartition:p.repartition,explication:"Le donut est une vue du cycle : les dépenses déjà réalisées, les réserves restantes et le disponible positif y sont représentés. Le déficit éventuel reste signé hors des secteurs positifs."};
  throw Error("Outil ou arguments non reconnus.");
}

const readOnlyAnnotations={readOnlyHint:true,destructiveHint:false,openWorldHint:false};
const noArguments={type:"object",properties:{},additionalProperties:false};
const toolDefinitions=[
  {name:"consulter_budget",alias:"consulter_budget_importe",description:"Lit exclusivement le dernier résumé budgétaire publié ou importé et confirmé par le propriétaire dans Alfred. Renvoie les comptes et leurs budgets à la date de publication. Vérifie genere_le et instantane_ancien ; ne présente jamais une ancienne valeur comme actuelle. Si absent, demande une nouvelle publication.",inputSchema:noArguments},
  {name:"expliquer_donut",alias:"expliquer_donut_importe",description:"Explique la répartition du donut du dernier résumé Alfred publié ou importé. Les chiffres sont ceux de la publication. Si aucun résumé n’existe, demande une nouvelle publication.",inputSchema:noArguments},

];
export const tools=[...toolDefinitions.flatMap(({name,alias,description,inputSchema})=>[name,alias].map(n=>({name:n,description,inputSchema,annotations:readOnlyAnnotations}))),...richTools];
const importedNames=new Map(toolDefinitions.flatMap(({name,alias})=>[[name,alias],[alias,alias]]));
const version="2026-07-28";
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
const rpc=(id,result)=>json({jsonrpc:"2.0",id,result});
const rpcError=(id,code,message)=>json({jsonrpc:"2.0",id:id??null,error:{code,message}});
// Shared by the private Site and the independent authenticated MCP Worker.
export async function encryptProposal(row,base,args,now){
  const id=random64(16),expires=Math.min(now+15*60000,row.pair_expiry_ms),iv=crypto.getRandomValues(new Uint8Array(12));
  const {publication,...change}=args,command={id,base,expires,...change},key=await crypto.subtle.importKey("raw",unpack64(row.aead_key),"AES-GCM",false,["encrypt"]);
  const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:new TextEncoder().encode("ALFRED-CMD2|"+row.pair_id+"|"+id+"|"+base+"|"+expires),tagLength:128},key,new TextEncoder().encode(JSON.stringify(command)));
  const encoded=base64url(new Uint8Array(ciphertext)),batch=change.action==='classer_operations';
  if(batch&&encoded.length>MAX_BATCH_CIPHERTEXT)throw new BatchProposalError('Lot trop volumineux. Réduis le nombre d’opérations.');
  return {id,base,expires,nonce:base64url(iv),ciphertext:encoded,...(batch?{count:change.items.length}:{})};
}
async function toolCall(params,request,env) {
  const name=params?.name,args=params?.arguments??{};
  try {
    if(!args||typeof args!=="object"||Array.isArray(args))throw Error("Arguments invalides.");
    let data;
    if(name==="proposer_modification"||name==="etat_modification"){
      const owner=ownerId(request);if(!owner||!env?.DB)throw Error("Identité ChatGPT ou stockage indisponible.");
      const now=Date.now(),{row,status}=await directState(env,owner,now);
      if(!row||!status?.paired||status.revoked)throw Error("Association active requise.");
      if(name==="etat_modification"){requireValid(exactKeys(args,[]));data={en_attente:status.command??null,dernier_resultat:status.receipt??null,historique_recus:Array.isArray(status.receipts)?status.receipts:[],message:'Un résultat expired, superseded ou unknown ne confirme pas l’état local. Vérifie Alfred ou republie avant de proposer une nouvelle modification.'};}
      else{
       const record=await loadEffective(env,owner,now);
       if(!record?.direct||record.payload.schema_version!==2||record.payload.jour_budget!==parisDay(now)||Date.parse(record.payload.genere_le)!==status.last)throw Error("Republie l’instantané complet aujourd’hui avant de proposer une modification.");
       validateProposal(args,record.payload);
       const command=await encryptProposal(row,status.last,args,now),{id,expires}=command;
       await relayCall(env,"propose",{pair:row.pair_id,command});
       data={id,statut:"à confirmer dans Alfred",expire_le:new Date(expires).toISOString(),message:"Aucune modification appliquée. Dans Alfred Android, ouvre Connexion ChatGPT puis Vérifier les demandes ChatGPT."};
      }
    }else{
      const importedName=importedNames.get(name)??(readTools.includes(name)?name:null);
      if(!importedName)throw Error("Outil ou arguments non reconnus.");
      data=await importedTool(importedName,args,request,env);
    }
    return {content:[{type:"text",text:JSON.stringify(data)}],structuredContent:data,isError:false};
  } catch(e) {return {content:[{type:"text",text:e.message}],isError:true};}
}
async function mcp(request,env) {
  let payload;try{payload=await boundedJSON(request);}catch{return rpcError(null,-32700,"JSON invalide");}
  if(!payload||payload.jsonrpc!=="2.0"||typeof payload.method!=="string")return rpcError(payload?.id,-32600,"Requête invalide");
  const {id,method,params}=payload;
  if(method.startsWith("notifications/"))return new Response(null,{status:204});
  if(method==="server/discover")return rpc(id,{supportedVersions:[version],capabilities:{tools:{}}});
  if(method==="initialize")return rpc(id,{protocolVersion:params?.protocolVersion??version,capabilities:{tools:{}},serverInfo:{name:"alfred",version:"0.5.0"}});
  if(method==="ping")return rpc(id,{});
  if(method==="tools/list")return rpc(id,{tools});
  if(method==="tools/call")return rpc(id,await toolCall(params,request,env));
  return rpcError(id,-32601,"Méthode inconnue");
}
const bridgeHtml=`<section class="card bridge"><h2>Mon instantané Alfred</h2><p>Publication directe chiffrée ou import manuel privé. Les demandes de modification sont confirmées exclusivement sur Alfred Android.</p>
<div class="result" id="stored-status" role="status" aria-live="polite">Vérification…</div>
<button id="remove-stored" type="button" class="secondary" hidden>Supprimer l’instantané</button>
<p class="muted">Le résumé complet direct reste accessible jusqu’à remplacement, révocation ou expiration de l’association (90 jours au maximum). Les résumés limités v1 expirent à minuit. Toutes les valeurs portent leur date de publication. La suppression ne retire pas les réponses déjà reçues dans tes conversations ChatGPT, ni les éventuelles sauvegardes techniques de l’hébergeur.</p>
<div id="direct-panel" hidden><h3>Associer Alfred Android</h3><p>Une association unique permet ensuite de publier depuis l’application. La clé de chiffrement ne passe jamais par le relais.</p><div id="direct-state" role="status"></div><button id="direct-new" type="button" hidden>Créer un code d’association</button><button id="direct-revoke" type="button" class="secondary" hidden>Retirer l’association</button><div id="direct-code-box" hidden><p>Copie ce code dans Alfred Android avant son expiration. Ne le partage pas ; efface ton presse-papiers après l’association.</p><input id="direct-code" type="password" readonly autocomplete="off" spellcheck="false" aria-label="Code d’association"><button id="direct-copy" type="button" class="secondary">Copier le code</button></div><p id="direct-result" role="status"></p></div><h3>Importer un nouveau résumé</h3><ol><li>Dans Alfred Android, exporte le résumé du compte et enregistre le fichier JSON sur ton téléphone.</li><li>Sélectionne-le ci-dessous. Son aperçu reste sur ton téléphone jusqu’à ta confirmation.</li><li>Vérifie les montants agrégés, puis confirme l’envoi à ce Site privé.</li></ol>
<p class="muted">Seuls les montants agrégés, dates et indicateurs du cycle sont acceptés. Aucun nom de compte, IBAN, transaction, nom de pochette ou secret. L'import remplace le précédent ; le plugin peut lire le résumé, pas modifier Alfred.</p>
<label for="snapshot-file">Sélectionner le fichier Alfred (JSON)</label><input id="snapshot-file" type="file" accept=".json,application/json">
<div id="validation-result" class="muted" role="status" aria-live="polite"></div><pre id="snapshot-preview" hidden></pre>
<label class="consent"><input type="checkbox" id="consent" disabled>J’accepte d’envoyer cet instantané budgétaire à ce Site OpenAI privé et de le rendre lisible par le plugin ChatGPT. Je peux retirer cet accès en supprimant l’instantané.</label>
<button id="upload-snapshot" type="button" disabled>Confirmer l’import</button>
<p id="bridge-result" role="status" aria-live="polite"></p>
<p>Outils du plugin : <code>consulter_budget</code>, <code>expliquer_donut</code>, <code>consulter_operations</code>, <code>consulter_pochettes</code>, <code>proposer_modification</code>.</p>
<p class="muted">Exemple après import : « Avec Alfred, combien puis-je dépenser aujourd’hui ? »</p></section>`;
const browserValidation= [
 `const MAX_EXPORT_BYTES=${MAX_EXPORT_BYTES},MAX_CENTS=${MAX_CENTS},DAY_MS=${DAY_MS};`,
 `const RULES=${JSON.stringify(RULES)},RHYTHMS=${JSON.stringify(RHYTHMS)},COMFORTS=${JSON.stringify(COMFORTS)},SNAP_KEYS=${JSON.stringify(SNAP_KEYS)};`,
 ...[exactKeys,requireValid,civilDate,parisDay,signedCents,positiveCents,validateSnapshot].map(x=>x.toString())
].join("\n");
const bridgeJs=`
${browserValidation}
const file=document.querySelector("#snapshot-file"), consent=document.querySelector("#consent"), upload=document.querySelector("#upload-snapshot"), preview=document.querySelector("#snapshot-preview"), validation=document.querySelector("#validation-result"), bridgeResult=document.querySelector("#bridge-result"), current=document.querySelector("#stored-status"), remove=document.querySelector("#remove-stored");
let draft=null, busy=false, fileEpoch=0;
const setUpload=()=>{upload.disabled=busy||!draft||!consent.checked;};
function clearDraft(){draft=null;file.value="";consent.checked=false;consent.disabled=true;preview.hidden=true;preview.textContent="";validation.textContent="";setUpload();}
async function refreshStored(){
  try{
    const response=await fetch("/api/snapshot",{credentials:"same-origin",cache:"no-store"});
    const d=await response.json();if(!response.ok)throw Error(d.message);
    current.textContent="";remove.hidden=!d.instantane;
    if(!d.instantane){current.textContent="Aucun instantané valide importé.";return;}
    const r=d.instantane,p=r.payload;
    const label=document.createElement("small");label.textContent=(p.schema_version===2?"Instantané complet":"Compte sélectionné")+" · exporté le "+new Date(p.genere_le).toLocaleString("fr-FR",{timeZone:"Europe/Paris"});
    const value=document.createElement("strong");value.textContent=p.schema_version===2?p.comptes.length+" compte(s) · "+p.operations.length+" opérations publiées":fmt.format(p.disponible_centimes/100)+" disponibles";
    const expires=document.createElement("small");expires.textContent="Lisible jusqu’au "+new Date(r.expire_le).toLocaleString("fr-FR",{timeZone:"Europe/Paris"})+" (heure de Paris)";
    current.append(label,value,expires);
  }catch{current.textContent="Impossible de vérifier l’instantané. Connecte-toi au Site privé.";remove.hidden=true;}
}
file.addEventListener("change",async()=>{
  const epoch=++fileEpoch;draft=null;consent.checked=false;consent.disabled=true;preview.hidden=true;preview.textContent="";validation.textContent="";bridgeResult.textContent="";setUpload();
  const f=file.files[0];if(!f)return;
  try{
    if(f.size>MAX_EXPORT_BYTES)throw Error("Fichier trop volumineux.");
    const parsed=validateSnapshot(JSON.parse(await f.text()));
    if(epoch!==fileEpoch)return;
    draft=parsed;preview.textContent=JSON.stringify(draft,null,2);preview.hidden=false;consent.disabled=false;validation.textContent="Aperçu local uniquement ; aucune donnée envoyée.";
  }catch(e){if(epoch===fileEpoch)validation.textContent=e.message||"Fichier invalide.";}
  setUpload();
});
consent.addEventListener("change",setUpload);
upload.addEventListener("click",async()=>{
  if(!draft||!consent.checked||busy)return;
  busy=true;file.disabled=true;consent.disabled=true;setUpload();bridgeResult.textContent="Import…";
  try{
    validateSnapshot(draft);
    const r=await fetch("/api/snapshot",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","X-Alfred-Import":"1"},body:JSON.stringify({consentement:true,instantane:draft})});
    const d=await r.json();if(!r.ok)throw Error(d.message);
    clearDraft();bridgeResult.textContent="Instantané importé. Le plugin peut maintenant lire ce résumé uniquement.";
    await refreshStored();
  }catch(e){bridgeResult.textContent=e.message||"Import indisponible.";}finally{file.disabled=false;busy=false;consent.disabled=!draft;setUpload();}
});
remove.addEventListener("click",async()=>{
  if(busy||!confirm("Supprimer l’instantané et retirer l’association directe éventuelle ? Le plugin ne pourra plus le consulter."))return;
  remove.disabled=true;
  try{
    const r=await fetch("/api/snapshot",{method:"DELETE",credentials:"same-origin",headers:{"X-Alfred-Import":"1"}});const d=await r.json();if(!r.ok)throw Error(d.message);
    bridgeResult.textContent=d.relais_revoque===false?"Accès au résumé retiré du Site. Suppression du chiffré sur le relais non confirmée ; il expire automatiquement.":"Instantané supprimé.";await refreshStored();await refreshDirect();
  }catch(e){bridgeResult.textContent=e.message||"Suppression indisponible.";}finally{remove.disabled=false;}
});
const directPanel=document.querySelector("#direct-panel"),directStateLabel=document.querySelector("#direct-state"),directNew=document.querySelector("#direct-new"),directRevoke=document.querySelector("#direct-revoke"),directBox=document.querySelector("#direct-code-box"),directCode=document.querySelector("#direct-code"),directCopy=document.querySelector("#direct-copy"),directResult=document.querySelector("#direct-result");
function clearCode(){directCode.value="";directBox.hidden=true;}
async function refreshDirect(){try{
 const r=await fetch("/api/direct",{credentials:"same-origin",cache:"no-store"}),d=await r.json();if(!r.ok||!d.configure){directPanel.hidden=true;return;}
 directPanel.hidden=false;directStateLabel.textContent="Association : "+d.association;
 directNew.hidden=d.association!=="absente";directRevoke.hidden=d.association==="absente";
 if(d.association==="active"||d.association==="expirée")clearCode();
}catch{directPanel.hidden=true;}}
directNew.addEventListener("click",async()=>{
 if(!confirm("Autoriser une association unique depuis ton application Alfred ?"))return;
 clearCode();directNew.disabled=true;
 try{const r=await fetch("/api/direct",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","X-Alfred-Import":"1"},body:JSON.stringify({consentement:true})}),d=await r.json();if(!r.ok)throw Error(d.message);
 directCode.value=d.code;directBox.hidden=false;directResult.textContent="Code valide 10 minutes.";await refreshDirect();
 }catch(e){directResult.textContent=e.message||"Association indisponible.";}finally{directNew.disabled=false;}
});
directCopy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(directCode.value);clearCode();directResult.textContent="Code copié. Colle-le dans Alfred puis efface le presse-papiers.";}catch{directCode.select();directResult.textContent="Sélectionne et copie le code.";}});
directRevoke.addEventListener("click",async()=>{if(!confirm("Retirer l’association et le dernier résumé publié directement ?"))return;clearCode();directRevoke.disabled=true;
 try{const r=await fetch("/api/direct",{method:"DELETE",credentials:"same-origin",headers:{"X-Alfred-Import":"1"}}),d=await r.json();if(!r.ok)throw Error(d.message);directResult.textContent=d.relais_revoque===false?"Association retirée du Site. Révocation sur le relais non confirmée ; retire aussi l’association locale sur le téléphone.":"Association retirée.";await refreshDirect();await refreshStored();}
 catch(e){directResult.textContent=e.message||"Révocation indisponible.";}finally{directRevoke.disabled=false;}
});
window.addEventListener("pagehide",clearCode);
refreshStored();refreshDirect();
`;

const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="dark"><meta name="description" content="Analyse privée du résumé budgétaire importé depuis Alfred Android, en lecture seule."><title>Alfred</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#101220;color:#f6f7fc;font:16px/1.5 system-ui,sans-serif}main{max-width:780px;padding:24px 18px 48px;margin:auto}header{display:flex;align-items:center;gap:14px;margin-bottom:24px}.symbol{border-radius:16px;background:#1a2038;border:1px solid #394067;width:48px;height:48px;display:grid;place-items:center;font-size:26px;font-weight:800;color:#ac8cff}h1{font-size:clamp(26px,5vw,36px);line-height:1.05;margin:0;font-weight:750;letter-spacing:-.7px}small,.muted{color:#a7afc9;font-size:14px}.notice{border:1px solid #373d61;background:#1b2140;border-radius:17px;padding:14px 18px;margin:16px 0 22px;color:#dedfff}.notice strong{color:#cfbeff}section.card{padding:21px;border-radius:24px;background:#181b2d;margin:16px 0;border:1px solid #242941}h2{font-size:20px;margin:0 0 12px}label{display:block;color:#a7afc9;margin-bottom:5px;font-size:14px}input{width:100%;border:1px solid #444d70;color:#f6f7fc;background:#101220;border-radius:13px;font:inherit;padding:12px}button{border:0;border-radius:13px;background:#a98cff;color:#13162a;font:700 16px/1.4 system-ui;padding:13px 20px;cursor:pointer}button:disabled{opacity:.6}button:focus-visible,input:focus-visible{outline:2px solid #d5c9ff;outline-offset:3px}.result{margin-top:16px;border-radius:15px;background:#20263e;padding:14px;min-height:74px}.result strong{display:block;font-size:26px}.footer{text-align:center;margin-top:24px;color:#a7afc9;font-size:14px}@media(max-width:420px){main{padding:19px 13px 36px}.card{padding:16px!important}}
.bridge h3{margin-top:24px}.bridge ol{padding-left:22px}.bridge li{margin-bottom:8px}.bridge pre{max-height:300px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;background:#101220;border:1px solid #444d70;border-radius:12px;padding:12px;font-size:13px}.bridge input[type=file]{padding:9px}.consent{display:flex;align-items:flex-start;gap:12px;margin:18px 0;color:#e3e7f6;font-size:15px}.consent input{width:20px;height:20px;flex:none;margin-top:3px}.secondary{margin-top:10px;background:#282c46;color:#e5e9f8}.bridge button{min-height:44px}.bridge code{overflow-wrap:anywhere;color:#c6b5ff}.bridge [hidden]{display:none!important}
</style></head>
<body><main><header><span class="symbol" aria-hidden="true">A</span><div><h1>Alfred</h1><small>Assistant budgétaire · connexion ChatGPT</small></div></header>
<div class="notice"><strong>Ton budget Alfred, avec ton accord.</strong> Le plugin consulte exclusivement le résumé que tu as publié volontairement ou importé et confirmé. Les données portent leur date de publication. Les modifications proposées attendent une confirmation dans Alfred Android. Aucun accès bancaire direct.</div>
${bridgeHtml}
<p class="footer">Site privé · confirmation sur Android · aucun accès bancaire direct</p></main>
<script>
const fmt = new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR"});
${bridgeJs}
</script></body></html>`;
export default {
  async fetch(request,env) {
    const path=new URL(request.url).pathname;
    if(path==="/mcp"&&request.method==="POST")return mcp(request,env);
    if(path==="/api/snapshot")return snapshotAPI(request,env);
    if(path==="/api/direct")return directAPI(request,env);
    if(path==="/mcp")return new Response(null,{status:405,headers:{Allow:"POST"}});
    if(path==="/"&&request.method==="GET")return new Response(html,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
    return new Response("Introuvable",{status:404});
  }
};
