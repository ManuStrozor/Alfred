import {budgetProjection,pendingTransaction} from './bankPending.ts';
import {sharedAccounts,defaultRichScope,richSnapshot,sharingAccountIdentity,type RichScope,type RichPublicationDetails,legacyPublication} from './chatGptRich.ts';
import type {LocalSnapshot} from './localRefresh.ts';
import {isSavingsAccount} from './reservation.ts';
import {stableUi} from '../design/uiProfile.ts';
import {addDays,inclusiveDays} from '../domain/dates.ts';

export type ShareStatus='off'|'ready'|'pending'|'error'|'review';
export type ShareConfiguration={scope:RichScope;automatic:boolean;lastPublished:number|null;publishedScope:RichScope|null;status:ShareStatus};
export function validScope(value:unknown):value is RichScope{
 if(!value||typeof value!=='object')return false;
 const s=value as RichScope;
 return Object.keys(s).length===3&&[0,30,90,365].includes(s.historique)&&typeof s.libelles==='boolean'&&typeof s.epargne==='boolean';
}
export const initialShareConfiguration:ShareConfiguration={scope:defaultRichScope,automatic:false,lastPublished:null,publishedScope:null,status:'off'};
export function parseShareConfiguration(json:unknown):ShareConfiguration{
 if(typeof json!=='string')throw Error('Paramètres du partage indisponibles.');
 const r=JSON.parse(json) as ShareConfiguration;
 if(!validScope(r.scope)||typeof r.automatic!=='boolean'||!['off','ready','pending','error','review'].includes(r.status)||r.lastPublished!==null&&(!Number.isSafeInteger(r.lastPublished)||r.lastPublished<=0)||r.publishedScope!==null&&!validScope(r.publishedScope))throw Error('Paramètres du partage indisponibles.');
 return r;
}
export function sameScope(a:RichScope,b:RichScope){return a.historique===b.historique&&a.libelles===b.libelles&&a.epargne===b.epargne;}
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
 const includedOps=from?dates.filter(date=>date>=from).sort():[],includedTransfers=from?transfers.filter(date=>date>=from).sort():[];
 const included=[...includedOps.slice(-250),...includedTransfers.slice(-100)].sort();
 return {available,earliest,options,from:included[0]??null,to:included.at(-1)??null,opIncluded:includedOps.length,transferIncluded:includedTransfers.length,hasSavings:sharedAccounts(snapshot,{...scope,epargne:true}).some(isSavingsAccount)};
}

/** One auto event, only from a successfully read local snapshot and while
 * the Android app is active. The native queue rechecks opt-in/service,
 * scope and account identity, plus the relay's atomic pending-command guard.
 * No retry loop, no network on an opted-out or legacy association. */
export type AutoShareTransport={
 connectionStatus:()=>Promise<string>;
 sharingConfiguration:(service:'mcp')=>Promise<string>;
 publishAutomatic:(json:string,proof:string,accountIds:string,service:'mcp')=>Promise<boolean>;
 pauseAutomaticSharing:(service:'mcp',review:boolean)=>Promise<boolean>;
};
export async function publishAutomaticSharing(snapshot:LocalSnapshot,transport:AutoShareTransport,now:Date,publication:RichPublicationDetails=legacyPublication){
 const current=JSON.parse(await transport.connectionStatus()) as {service:unknown;association:unknown;pending:unknown};
 if(current.service!=='mcp'||current.association!=='active'||current.pending!==false)return false;
 const config=parseShareConfiguration(await transport.sharingConfiguration('mcp'));
 if(!config.automatic)return false;
 if(stableUi(snapshot.prefs).hideAmounts){await transport.pauseAutomaticSharing('mcp',true);return false;}
 try{
  const p=richSnapshot(snapshot,config.scope,now,true,publication);
  return await transport.publishAutomatic(p.json,p.proof,sharingAccountIdentity(snapshot,config.scope),'mcp');
 }catch(e){try{await transport.pauseAutomaticSharing('mcp',false);}catch{}throw e;}
}
