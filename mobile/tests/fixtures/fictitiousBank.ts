/** J5a: a synthetic, read-only statement provider. No URLs, credentials or banking SDK. */
import { assertCivilDate } from '../../src/domain/dates.ts';
import paging from '../../src/data/readBankPages.cjs';
import { assertCents } from '../../src/domain/money.ts';
export const DEMO_ACCOUNT='demo:current', DEMO_POCKET='demo:courses', SOURCE='demo-j5a', EXTERNAL='fiction:current:01';
export type Entry={externalId:string;day:string;label:string;category:string;cents:number};
export type Statement={provider:string;externalAccount:string;currency:'EUR';balance:number;asOf:string;revision:number;entries:Entry[]};
export class DemoConsentExpired extends Error {}
export interface ReadOnlyBankAdapter { read(day:string, revision:number,expireOnPageTwo?:boolean):Promise<Statement> }
export const fictitiousBank:ReadOnlyBankAdapter={
 async read(day,revision,expireOnPageTwo=false) {
  assertCivilDate(day);
  if(![1,2,3].includes(revision))throw Error('Relevé de démonstration inconnu.');
  const entries:Entry[]=[
    {externalId:'op-001',day,label:'Carrefour (démo)',category:'Alimentaire',cents:-4000},
    {externalId:'op-002',day,label:'Freebox (démo)',category:'Internet',cents:-3000},
  ];
  if(revision>=2)entries.push({externalId:'op-003',day,label:'Marché (démo)',category:'Alimentaire',cents:-2000});
  if(revision===3)entries.push({externalId:'op-004',day,label:'Épicerie (démo)',category:'Alimentaire',cents:-2000});
  // Newest first: on expiry page one already contained the uncommitted new purchase.
  const sorted=[...entries].reverse();
  const all=await paging.readBankPages<Entry,Entry>(async key=>{
    if(!key)return {transactions:sorted.slice(0,1),continuation_key:'page-2'};
    if(expireOnPageTwo)throw new DemoConsentExpired('Autorisation fictive expirée à la page 2. Aucune opération importée.');
    return {transactions:sorted.slice(1)};
  },e=>e,e=>e.externalId,(a,b)=>a.day===b.day&&a.cents===b.cents&&a.label===b.label&&a.category===b.category);
  return {provider:SOURCE,externalAccount:EXTERNAL,currency:'EUR',balance:100000+entries.reduce((sum,e)=>sum+e.cents,0),asOf:day,revision,entries:all.reverse()};
 }
};
export function checkStatement(s:Statement,day:string,revision:number) {
 if(s.provider!==SOURCE||s.externalAccount!==EXTERNAL||s.currency!=='EUR'||s.revision!==revision||s.asOf!==day)throw Error('Le relevé ne correspond pas au compte de démonstration.');
 assertCivilDate(s.asOf);assertCents(s.balance);
 const seen=new Set<string>();
 for(const e of s.entries){
   if(!e.externalId||seen.has(e.externalId)||!e.label.trim()||e.day!==day||!assertCents(e.cents))throw Error('Opération de démonstration invalide ou dupliquée.');
   seen.add(e.externalId);
 }
}
