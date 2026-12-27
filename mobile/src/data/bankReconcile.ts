import {assertCivilDate} from '../domain/dates.ts';
import {assertCents} from '../domain/money.ts';
import {safeMetadata} from './customMovementRules.ts';
export type BankObservation={reference:string|null;fingerprint:string;duplicate:boolean;date:string;dateSource?:'booking'|'transaction'|'value';cents:number;label:string;metadata?:unknown};
const amountReasonKeys=['currencyMissing','currencyUnsupported','amountType','amountFormat','amountPrecision','amountSign'] as const;
type AmountReasons=Record<typeof amountReasonKeys[number],number>;
export type ObservationGap={amountReasons?:AmountReasons;withheld:number;missingDate:number;invalidDate:number;invalidAmount:number;invalidDirection:number;invalidStatus:number};
export function validateObservationGap(g:unknown,observations:number):ObservationGap|undefined{
 if(g===undefined)return undefined;
 if(!g||typeof g!=='object')throw Error('Diagnostic bancaire incompatible.');
 const r=g as ObservationGap,keys=['missingDate','invalidDate','invalidAmount','invalidDirection','invalidStatus'] as const;
 if(!Number.isSafeInteger(r.withheld)||r.withheld<=0||r.withheld+observations>3000||!keys.every(k=>Number.isSafeInteger(r[k])&&r[k]>=0)||keys.reduce((n,k)=>n+r[k],0)!==r.withheld)throw Error('Diagnostic bancaire incompatible.');
 const ar=r.amountReasons;
 if(ar!==undefined&&(!ar||typeof ar!=='object'||!amountReasonKeys.every(k=>Number.isSafeInteger(ar[k])&&ar[k]>=0)||amountReasonKeys.reduce((n,k)=>n+ar[k],0)!==r.invalidAmount))throw Error('Diagnostic bancaire incompatible.');
 return {withheld:r.withheld,missingDate:r.missingDate,invalidDate:r.invalidDate,invalidAmount:r.invalidAmount,invalidDirection:r.invalidDirection,invalidStatus:r.invalidStatus,...(ar?{amountReasons:Object.fromEntries(amountReasonKeys.map(k=>[k,ar[k]])) as AmountReasons}:{})};
}
export function observationGapLabel(g:ObservationGap){return [[g.missingDate,'date absente'],[g.invalidDate,'date invalide ou hors période'],...(g.amountReasons?[[g.amountReasons.currencyMissing,'devise absente'],[g.amountReasons.currencyUnsupported,'devise non EUR ou non reconnue'],[g.amountReasons.amountType,'montant non transmis en texte décimal (format banque à vérifier)'],[g.amountReasons.amountFormat,'format/plage de montant incompatible'],[g.amountReasons.amountPrecision,'fraction de centime réelle'],[g.amountReasons.amountSign,'signe contradictoire']]:[[g.invalidAmount,'montant/devise incompatible']]),[g.invalidDirection,'sens invalide'],[g.invalidStatus,'statut absent']].filter(([n])=>Number(n)>0).map(([n,label])=>n+' '+label).join(', ');}
export type ReconcileSlot={id:string;observation:BankObservation;status:'pending'|'accepted'|'linked'|'ignored'|'superseded';externalId?:string;historical:boolean;seen:boolean;explicit?:boolean};
export type ReconcileState={institution:string;accountName:string;slots:ReconcileSlot[];observedExternalIds?:string[]};
export type KnownBankRow={externalId?:string;date:string;amountCents:number;label:string;source:string};
export type ReconciledRow={id:string;date:string;cents:number;label:string;metadata?:unknown};
const keyRE=/^[\w-]{43}$/;
const norm=(s:string)=>s.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
const confirmedDate=(o:BankObservation)=>!o.dateSource||o.dateSource==='booking';
const same=(o:BankObservation,k:KnownBankRow)=>o.date===k.date&&o.cents===k.amountCents;
const similar=(o:BankObservation,k:KnownBankRow)=>o.cents===k.amountCents&&(o.date===k.date||norm(o.label)===norm(k.label));
const near=(a:string,b:string)=>Math.abs(Date.parse(a)-Date.parse(b))<=7*86400000;
const suspicious=(o:BankObservation,k:KnownBankRow)=>similar(o,k)||(norm(o.label)===norm(k.label)&&near(o.date,k.date));
export function validateObservations(raw:unknown,from:string,to:string):BankObservation[]{
 if(!Array.isArray(raw)||raw.length>3000)throw Error('Observations bancaires incompatibles.');
 const refs=new Set<string>(),fingerprints=new Map<string,string>();
 return raw.map(o=>{
  if(!o||typeof o!=='object'||(typeof o.fingerprint!=='string'||!keyRE.test(o.fingerprint))||typeof o.duplicate!=='boolean'||(o.reference!==null&&(typeof o.reference!=='string'||!keyRE.test(o.reference)||o.duplicate||refs.has(o.reference)))||(o.dateSource!==undefined&&!['booking','transaction','value'].includes(o.dateSource))||typeof o.label!=='string'||o.label.length>130)throw Error('Observation bancaire incompatible.');
  assertCivilDate(o.date);assertCents(o.cents);if(o.date<from||o.date>to)throw Error('Observation hors période.');
  const fundamental=JSON.stringify([o.date,o.cents]);const prior=fingerprints.get(o.fingerprint);if(prior&&prior!==fundamental)throw Error('Empreinte bancaire contradictoire.');fingerprints.set(o.fingerprint,fundamental);
  if(o.reference)refs.add(o.reference);
  return {reference:o.reference,fingerprint:o.fingerprint,duplicate:o.duplicate,date:o.date,...(o.dateSource?{dateSource:o.dateSource}:{}),cents:o.cents,label:o.label,metadata:safeMetadata(o.metadata)};
 });
}
export function candidateMatches(slot:ReconcileSlot,known:KnownBankRow[],observed:string[]=[]){return known.filter(k=>k.source==='bank'&&!!k.externalId&&!observed.includes(k.externalId)&&similar(slot.observation,k));}
/** A multiset of observed rows, never a hash-as-ID. Each occurrence/known row
 * may be consumed only once. Uncertain changes are retained for review. */
export function planBankReconciliation(observations:BankObservation[],known:KnownBankRow[],prior:ReconcileState,from:string,to:string,historical:boolean,makeId:()=>string,incomplete=false){
 const state:ReconcileState={...prior,slots:prior.slots.map(s=>({...s,seen:s.observation.date<from||s.observation.date>to?s.seen:false}))};
 const rows:ReconciledRow[]=[],used=new Set<string>(),taken=new Set<number>(),slotsUsed=new Set<string>();
 const emit=(o:BankObservation,id:string,k?:KnownBankRow)=>{
  if(used.has(id))throw Error('Occurrence bancaire déjà rapprochée.');
  used.add(id);rows.push({id,date:k?.date??o.date,cents:k?.amountCents??o.cents,label:k?.label??o.label,metadata:o.metadata});
 };
 const attach=(slot:ReconcileSlot,o:BankObservation,i:number)=>{
  if(slot.status!=='pending'&&slot.status!=='ignored'){
   const external=slot.externalId,k=known.find(k=>k.externalId===external);
   if(!external||used.has(external)||(!confirmedDate(o)&&!slot.explicit)||(k&&confirmedDate(o)&&!confirmedDate(slot.observation)&&o.date!==k.date)||(k&&!same(o,k)&&!(slot.explicit&&o.cents===k.amountCents)))return false;
   emit(o,external,k);
  }
  slot.seen=true;slotsUsed.add(slot.id);taken.add(i);
  slot.observation={...o,reference:o.reference??slot.observation.reference};
  slot.historical=slot.historical&&historical;return true;
 };
 // Stable unique references (including aliases explicitly/automatically linked earlier) win first.
 observations.forEach((o,i)=>{
  if(!o.reference)return;
  const slot=state.slots.find(s=>s.status!=='superseded'&&s.observation.reference===o.reference&&!slotsUsed.has(s.id));
  const k=known.find(k=>k.externalId===o.reference);
  if(k&&same(o,k)&&!used.has(o.reference)&&(confirmedDate(o)||slot?.explicit)){if(slot?.externalId===o.reference){attach(slot,o,i);}else{emit(o,o.reference,k);taken.add(i);}return;}
  if(slot){const linked=known.find(k=>k.externalId===slot.externalId);if((!linked&&slot.observation.date===o.date&&slot.observation.cents===o.cents)||(linked&&(same(o,linked)||(slot.explicit&&o.cents===linked.amountCents))))attach(slot,o,i);return;}
 });
 // Match previous groups as a multiset, retaining order only for indistinguishable
 // local slots, never letting a different reference overwrite a stable alias.
 const groups=new Map<string,number[]>();observations.forEach((o,i)=>{if(!taken.has(i))groups.set(o.fingerprint,[...(groups.get(o.fingerprint)??[]),i]);});
 for(const [fp,indices] of groups){
  let pendingIndices=indices.slice();
  const candidates=state.slots.filter(s=>s.status!=='superseded'&&s.observation.fingerprint===fp&&!slotsUsed.has(s.id)&&(!s.externalId||!used.has(s.externalId)));
  if(pendingIndices.length===1&&candidates.length===1){const i=pendingIndices[0]!,o=observations[i]!,slot=candidates[0]!;
    if((!slot.observation.reference||slot.observation.reference===o.reference)&&(!o.duplicate||slot.observation.duplicate)&&(!o.reference||!slot.observation.reference||o.reference===slot.observation.reference)){
      if(attach(slot,o,i))pendingIndices=[];
    }
  }else if(pendingIndices.every(i=>!observations[i]!.reference)&&candidates.every(s=>!s.observation.reference)){
   // Identical rows can be maintained as separate previously seen slots. Any
   // excess is held; any disappearance is detected below, never auto-deleted.
   const count=Math.min(pendingIndices.length,candidates.length);
   for(let j=0;j<count;j++)attach(candidates[j]!,observations[pendingIndices[j]!]!,pendingIndices[j]!);
   pendingIndices=pendingIndices.filter(i=>!taken.has(i));
  }
  for(const i of pendingIndices){
   const o=observations[i]!;
   const contenders=known.filter(k=>!used.has(k.externalId??'')&&suspicious(o,k));
   const otherReview=state.slots.some(s=>s.status!=='superseded'&&!slotsUsed.has(s.id)&&suspicious(o,{date:s.observation.date,amountCents:s.observation.cents,label:s.observation.label,source:'bank'}));
   const uniqueObservation=observations.filter(v=>v.date===o.date&&v.cents===o.cents).length===1;
   // Distinct authoritative IDs are safe only if no unmatched potentially
   // equivalent prior posting remains; a missing ID needs an isolated occurrence.
   const consumedSlot=state.slots.some(s=>s.status!=='superseded'&&s.observation.fingerprint===fp&&s.externalId&&used.has(s.externalId)&&!slotsUsed.has(s.id));
   const safe=confirmedDate(o)&&(!incomplete||!!o.reference)&&!o.duplicate&&!consumedSlot&&!contenders.length&&!otherReview&&(!o.reference||!known.some(k=>k.externalId===o.reference))&&(!!o.reference||uniqueObservation&&indices.length===1&&candidates.length===0);
   if(safe&&o.reference){emit(o,o.reference);taken.add(i);continue;}
   const id=makeId();const externalId=safe?'local:'+id:undefined;
   const slot:ReconcileSlot={id,observation:o,status:safe?'linked':'pending',externalId,historical,seen:true};state.slots.push(slot);slotsUsed.add(id);taken.add(i);
   if(safe&&externalId)emit(o,externalId);
  }
 }
 if(state.slots.length>20000)throw Error('Trop de rapprochements locaux ; aucune écriture.');
 const missingKnown=known.filter(k=>k.source==='bank'&&k.date>=from&&k.date<=to&&!used.has(k.externalId??'')).length;
 const pending=state.slots.filter(s=>s.status==='pending'&&(s.observation.date>=from&&s.observation.date<=to)).length;
 const ignored=state.slots.filter(s=>s.status==='ignored'&&s.seen&&s.observation.date>=from&&s.observation.date<=to).length;
 state.observedExternalIds=[...used];
 return {rows,state,missingKnown,pending,ignored};
}
