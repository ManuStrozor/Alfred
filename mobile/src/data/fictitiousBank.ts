/** J5a: a synthetic, read-only statement provider. No URLs, credentials or banking SDK. */
import { assertCivilDate } from '../domain/dates.ts';
import { assertCents } from '../domain/money.ts';
export const DEMO_ACCOUNT='demo:current', DEMO_POCKET='demo:courses', SOURCE='demo-j5a', EXTERNAL='fiction:current:01';
export type Entry={externalId:string;day:string;label:string;category:string;cents:number};
export type Statement={provider:string;externalAccount:string;currency:'EUR';balance:number;asOf:string;revision:number;entries:Entry[]};
export interface ReadOnlyBankAdapter { read(day:string, revision:number):Promise<Statement> }
export const fictitiousBank:ReadOnlyBankAdapter={
 async read(day,revision) {
  assertCivilDate(day);
  if(revision!==1&&revision!==2)throw Error('Relevé de démonstration inconnu.');
  const entries:Entry[]=[
    {externalId:'op-001',day,label:'Carrefour (démo)',category:'Alimentaire',cents:-4000},
    {externalId:'op-002',day,label:'Freebox (démo)',category:'Internet',cents:-3000},
  ];
  if(revision===2)entries.push({externalId:'op-003',day,label:'Marché (démo)',category:'Alimentaire',cents:-2000});
  return {provider:SOURCE,externalAccount:EXTERNAL,currency:'EUR',balance:revision===1?93000:91000,asOf:day,revision,entries};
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
