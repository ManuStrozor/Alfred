import {budgetProjection,pendingTransaction} from './bankPending.ts';
import {sharedAccounts,defaultRichScope,richSnapshot,sharingAccountIdentity,type RichScope,type RichPublicationDetails,legacyPublication} from './chatGptRich.ts';
import type {LocalSnapshot} from './localRefresh.ts';
import {isSavingsAccount} from './reservation.ts';
import {stableUi} from '../design/uiProfile.ts';
import {addDays,inclusiveDays} from '../domain/dates.ts';
import {SHARE_FAMILIES,familyEnabled,validRichScope,type ShareFamily} from './shareFamilies.ts';
import type {RichProjection} from './chatGptRich.ts';

export type ShareStatus='off'|'ready'|'pending'|'error'|'review';
export type ShareConfiguration={scope:RichScope;automatic:boolean;background:boolean;lastPublished:number|null;publishedScope:RichScope|null;status:ShareStatus};
export function validScope(value:unknown):value is RichScope{
 return validRichScope(value);
}
export const initialShareConfiguration:ShareConfiguration={scope:defaultRichScope,automatic:false,background:false,lastPublished:null,publishedScope:null,status:'off'};
export function parseShareConfiguration(json:unknown):ShareConfiguration{
 if(typeof json!=='string')throw Error('Paramètres du partage indisponibles.');
 const r=JSON.parse(json) as ShareConfiguration;
 if(!validScope(r.scope)||typeof r.automatic!=='boolean'||r.background!==undefined&&typeof r.background!=='boolean'||r.background===true&&!r.automatic||!['off','ready','pending','error','review'].includes(r.status)||r.lastPublished!==null&&(!Number.isSafeInteger(r.lastPublished)||r.lastPublished<=0)||r.publishedScope!==null&&!validScope(r.publishedScope))throw Error('Paramètres du partage indisponibles.');
 return {...r,background:r.background===true};
}
export function sameScope(a:RichScope,b:RichScope){return a.historique===b.historique&&a.libelles===b.libelles&&a.epargne===b.epargne&&JSON.stringify(a.familles)===JSON.stringify(b.familles);}
export type SharingFamilyCounts=Record<ShareFamily,{transmitted:number;total:number}>;
/** Counts derive from the final payload, including row caps and byte-size trimming.
 * Disabled totals never pretend that an omitted section was empty locally. */
export function sharingFamilyCounts(p:RichProjection['payload']):SharingFamilyCounts{
 const row=(n:number,total=n)=>({transmitted:n,total});
 const raw:SharingFamilyCounts={comptes:row(p.comptes.length),budget:row(p.comptes.filter(a=>a.budget!==null).length),pochettes:row(p.pochettes.length),operations:row(p.operations.length,p.historique.total),deplacements:row(p.deplacements.length,p.historique.deplacements_total),previsions:row(p.previsions.length),previsionnel:row(p.enrichissement?.previsionnel.length??0),cycles:row(p.cycles.length),regles:row(p.regles.length),paie:row(p.paie?1:0),rappels:row(p.enrichissement?.rappels?1:0)};
 for(const f of SHARE_FAMILIES)if(!familyEnabled(p.scope,f))raw[f]=row(0);
 return raw;
}
export function sharingHistory(snapshot:LocalSnapshot,scope:RichScope){
 const {data:d,prefs,day}=snapshot;
 const ids=new Set(sharedAccounts(snapshot,scope).map(a=>a.id));
 const projection=budgetProjection(d,day,undefined,prefs.paydaySchedule);
 const dates=[...projection.booked,...(d.bankInternalMovements??[]),...projection.effective.filter(p=>!p.ignored).map(p=>pendingTransaction(p))]
  .filter(t=>ids.has(t.accountId)&&t.date<=day).map(t=>t.date);
 const transfers=d.transfers.filter(t=>ids.has(t.fromAccountId)&&ids.has(t.toAccountId)&&t.date<=day).map(t=>t.date);
 const all=[...dates,...transfers].sort(),earliest=all[0]??null;
 const available=earliest?inclusiveDays(earliest,day):0;
 const options:[{value:0;label:string},...{value:RichScope['historique'];label:string}[]]=[{value:0,label:'Aucun historique'}];
 if(available>0){
  const max=available<=30?30:available<=90?90:365;
  // Do not silently rewrite an explicitly stored larger window. Label it
  // with its actual effective coverage and retain its documented ceiling.
  const ceiling=Math.max(max,scope.historique);
  for(const days of [30,90,365] as const){
   if(days>=ceiling&&days!==ceiling)continue;
   if(days>available&&days!==ceiling&&days!==scope.historique)continue;
   options.push({value:days,label:days>=available?'Tout disponible (max. '+days+' j)':days+' jours'});
  }
 }else if(scope.historique) options.push({value:scope.historique,label:'Aucune opération (max. '+scope.historique+' j)'});
 const from=scope.historique?addDays(day,1-scope.historique):null;
 const includedOps=from&&familyEnabled(scope,'operations')?dates.filter(date=>date>=from).sort():[],includedTransfers=from&&familyEnabled(scope,'deplacements')?transfers.filter(date=>date>=from).sort():[];
 const included=[...includedOps.slice(-250),...includedTransfers.slice(-100)].sort();
 return {available,earliest,options,from:included[0]??null,to:included.at(-1)??null,opIncluded:includedOps.length,transferIncluded:includedTransfers.length,hasSavings:sharedAccounts(snapshot,{...scope,epargne:true}).some(isSavingsAccount)};
}

/** One auto event, only from a successfully read local snapshot and while
 * the Android app is active or an explicit background grant is present. The native queue rechecks opt-in/service,
 * scope and account identity, plus the relay's atomic pending-command guard.
 * No retry loop, no network on an opted-out or legacy association. */
export type AutoShareTransport={
 connectionStatus:()=>Promise<string>;
 sharingConfiguration:(service:'mcp')=>Promise<string>;
 publishAutomatic:(json:string,proof:string,accountIds:string,service:'mcp',background:boolean)=>Promise<boolean>;
 pauseAutomaticSharing:(service:'mcp',review:boolean)=>Promise<boolean>;
};
export async function publishAutomaticSharing(snapshot:LocalSnapshot,transport:AutoShareTransport,now:Date,publication:RichPublicationDetails=legacyPublication,background=false,canSend:()=>Promise<boolean>=async()=>true){
 const current=JSON.parse(await transport.connectionStatus()) as {service:unknown;association:unknown;pending:unknown};
 if(current.service!=='mcp'||current.association!=='active'||current.pending!==false)return false;
 const config=parseShareConfiguration(await transport.sharingConfiguration('mcp'));
 if(!config.automatic||background&&!config.background)return false;
 // A selective grant can never silently reuse a different or legacy approval.
 // Native persistence makes the same check atomically before any network call.
 if((config.scope.familles!==undefined||config.publishedScope!==null)&&(!config.publishedScope||!sameScope(config.scope,config.publishedScope))){await transport.pauseAutomaticSharing('mcp',true);return false;}
 if(stableUi(snapshot.prefs).hideAmounts){await transport.pauseAutomaticSharing('mcp',true);return false;}
 try{
  const p=richSnapshot(snapshot,config.scope,now,true,publication);
  if(!await canSend())return false;
  return await transport.publishAutomatic(p.json,p.proof,sharingAccountIdentity(snapshot,config.scope),'mcp',background);
 }catch(e){try{await transport.pauseAutomaticSharing('mcp',false);}catch{}throw e;}
}
