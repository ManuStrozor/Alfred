import { assertCents } from '../domain/money.ts';
import { addDays, assertCivilDate } from '../domain/dates.ts';
import { balanceAt } from '../domain/forecast.ts';
import { quinzaineInterestForYear, quinzaineStart, type DatedMovement } from '../domain/interest.ts';
import type { Account, SavingsRule } from '../domain/types.ts';
import { newId, toForecastInput, type AlfredRepository, type AlfredData } from './repositories.ts';
import { euroPortfolio } from './reservation.ts';

function validRate(bps:number){if(!Number.isInteger(bps)||bps<0||bps>10000)throw Error('Saisis un taux annuel entre 0 et 100 %, avec deux décimales au maximum.');}
function rule(a:string,from:string,bps:number,old?:SavingsRule):SavingsRule{
  assertCivilDate(from);validRate(bps);
  if(!['01','16'].includes(from.slice(-2)))throw Error('La date du taux doit être un 1er ou un 16.');
  return {...old,id:old?.id??newId('rate'),accountId:a,effectiveFrom:from,rateBps:bps,interestMode:'quinzaine',capitalization:'dec31'};
}
export async function createBook(r:AlfredRepository,name:string,opening:number,day:string,bps:number){
  assertCivilDate(day);assertCents(opening);
  if(!name.trim()||opening<0)throw Error('Nom et solde de départ positif ou nul requis.');
  const d=await r.loadAll();
 const normalized=(v:string)=>v.trim().toLowerCase().replace(/\s*·\s*\d{4}$/,'');
 if(d.accounts.some(a=>!a.archivedAt&&a.id.startsWith('eb:')&&['bank_savings','regulated_savings'].includes(a.type)&&normalized(a.name)===normalized(name)))throw Error('Ce livret semble déjà connecté. Consulte-le dans Comptes.');
 const p=euroPortfolio(d,day);assertCents(p.real+opening);assertCents(p.available+opening);
  const id=newId('livret');
  await r.addAccount({id,name:name.trim(),type:'regulated_savings',currency:'EUR',openingBalanceCents:opening,openingDate:day,
    savingsRules:[rule(id,quinzaineStart(day),bps)]});
  return id;
}
export async function saveBookRate(r:AlfredRepository,id:string,from:string,bps:number|null){
 const a=(await r.loadAll()).accounts.find(x=>x.id===id&&!x.archivedAt&&x.currency==='EUR'&&x.type==='regulated_savings');
 if(!a)throw Error('Livret indisponible.');
 const old=a.savingsRules.find(x=>x.effectiveFrom===from);
 if(from<quinzaineStart(a.openingDate)|| (bps===null&&!old))throw Error('Date antérieure au suivi ou taux introuvable.');
 const rates=a.savingsRules.filter(x=>x.effectiveFrom!==from);
 if(bps!==null)rates.push(rule(a.id,from,bps,old));
 await r.updateAccount({...a,savingsRules:rates.sort((x,y)=>x.effectiveFrom.localeCompare(y.effectiveFrom))});
}
function datedFacts(d:AlfredData,a:Account,from:string,to:string):DatedMovement[]{
 const inWindow=(day:string)=>day>=a.openingDate&&day>=from&&day<=to;
 return [...d.transactions.filter(x=>x.accountId===a.id&&x.status==='booked'&&inWindow(x.date)).map(x=>({date:x.date,amountCents:x.amountCents})),
 ...d.transfers.filter(x=>(x.fromAccountId===a.id||x.toAccountId===a.id)&&inWindow(x.date)).map(x=>({date:x.date,amountCents:x.amountCents*(x.toAccountId===a.id?1:-1)}))];
}
// The opening snapshot is not the original bank opening. Midyear we conservatively
// treat it as a deposit: we cannot reconstruct an unknown history before the snapshot.
export function bookOutlook(d:AlfredData,a:Account,day:string,monthly:number){
 assertCivilDate(day);assertCents(monthly);if(monthly<0||a.type!=='regulated_savings'||a.currency!=='EUR'||a.openingDate>day)throw Error('Simulation indisponible.');
 const year=Number(day.slice(0,4)),jan=year+'-01-01',next=year+1;
 const facts={...toForecastInput(d),transactions:d.transactions.filter(x=>x.status==='booked')};
 const real=assertCents(balanceAt(facts,a.id,day)),prior=assertCents(balanceAt(facts,a.id,addDays(jan,-1)));
 const mv=datedFacts(d,a,jan,day);
 let base=prior;
 if(a.openingDate===jan)base=a.openingBalanceCents;
 else if(a.openingDate>jan)mv.push({date:a.openingDate,amountCents:a.openingBalanceCents});
 const current=quinzaineInterestForYear(a,year,base,mv);
 // Independent scenario, not a balance forecast: current balance assumed productive
 // on Jan 1, no estimated interest for this year automatically rolled into the base.
 const paid=assertCents(monthly*12),principal=assertCents(real+paid);
 const deposits=Array.from({length:12},(_,i)=>({date:next+'-'+String(i+1).padStart(2,'0')+'-01',amountCents:monthly}));
 const hypothesis=quinzaineInterestForYear(a,next,real,deposits);
 return {year,next,real,annualInterest:assertCents(current.interestCents),paid,
   interest:assertCents(hypothesis.interestCents), projected:assertCents(principal+hypothesis.interestCents)};
}
