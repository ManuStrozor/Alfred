import type {Pocket} from '../domain/types.ts';
import type {PocketCommitment,CommitmentFrequency} from '../domain/commitments.ts';
import {commitmentRate,validateCommitment} from '../domain/commitments.ts';
import {isCivilDate} from '../domain/dates.ts';

/** A bounded patch to one published, local pocket. `rate_date` is the
 * effective date of a *tariff*, never a way to rewrite the activation date.
 * Omitted fields and all other rate rows are preserved. */
export type PocketSchedulePatch={first_due?:string;end_date?:string|null;frequency?:CommitmentFrequency;interval?:number;rate_date?:string;rate_cents?:number};
const fields=['first_due','end_date','frequency','interval','rate_date','rate_cents'] as const;
const frequencies=['weekly','monthly','yearly'];
const date=(v:unknown):v is string=>typeof v==='string'&&isCivilDate(v)&&v>='1900-01-01'&&v<='2199-12-31';
export function validPocketSchedulePatch(v:unknown,day:string):v is PocketSchedulePatch{
 if(!v||typeof v!=='object'||Array.isArray(v))return false;
 const keys=Object.keys(v),p=v as PocketSchedulePatch;
 if(!keys.length||keys.length>fields.length||!keys.every(k=>fields.includes(k as typeof fields[number])))return false;
 if(Object.hasOwn(p,'first_due')&&(!date(p.first_due)||p.first_due<day))return false;
 if(Object.hasOwn(p,'end_date')&&p.end_date!==null&&(!date(p.end_date)||p.end_date<day))return false;
 if(Object.hasOwn(p,'frequency')&&!frequencies.includes(p.frequency??''))return false;
 if(Object.hasOwn(p,'interval')&&(!Number.isInteger(p.interval)||p.interval!<1||p.interval!>52))return false;
 if(Object.hasOwn(p,'rate_date')!==Object.hasOwn(p,'rate_cents'))return false;
 if(Object.hasOwn(p,'rate_date')&&(!date(p.rate_date)||p.rate_date<day||!Number.isSafeInteger(p.rate_cents)||p.rate_cents!<0||p.rate_cents!>100000000))return false;
 return true;
}
export function pocketScheduleChange(pocket:Pocket,patch:unknown,day:string):PocketCommitment{
 if(!validPocketSchedulePatch(patch,day)||!pocket.accountId||pocket.archivedAt||pocket.budgetFrequency==='goal')throw Error('Échéancier de pochette invalide.');
 const prior=pocket.commitment;
 const firstDue=patch.first_due??prior?.firstDue;
 const frequency=patch.frequency??prior?.frequency??pocket.budgetFrequency;
 const interval=patch.interval??prior?.interval??1;
 const endDate=Object.hasOwn(patch,'end_date')?patch.end_date??undefined:prior?.endDate;
 if(!firstDue||!frequency||!frequencies.includes(frequency))throw Error('Précise la première échéance et la fréquence de l’engagement.');
 if(!prior&&(!Number.isSafeInteger(pocket.budgetCents)||pocket.budgetCents!<0))throw Error('Tarif initial indisponible.');
 const rates=prior?prior.rates.map(r=>({...r})):[{from:day,amountCents:pocket.budgetCents!}];
 if(patch.rate_date!==undefined){if(endDate&&patch.rate_date>endDate)throw Error('Le tarif doit prendre effet avant la fin de l’engagement.');const at=rates.findIndex(r=>r.from===patch.rate_date),row={from:patch.rate_date,amountCents:patch.rate_cents!};if(at<0)rates.push(row);else rates[at]=row;rates.sort((a,b)=>a.from.localeCompare(b.from));}
 // Do not hand across internal activation/history fields; the normal local
 // saveEnvelope path derives them from the stored pocket and current day.
 const next:PocketCommitment={kind:prior?.kind??'other',firstDue,frequency:frequency as CommitmentFrequency,interval,...(endDate?{endDate}:{}),rates};
 validateCommitment(next);
 if(prior&&prior.firstDue===next.firstDue&&prior.frequency===next.frequency&&prior.interval===next.interval&&prior.endDate===next.endDate&&JSON.stringify(prior.rates)===JSON.stringify(next.rates))throw Error('Échéancier inchangé.');
 return next;
}
const rhythmLabel:Record<CommitmentFrequency,string>={weekly:'semaine(s)',monthly:'mois',yearly:'année(s)'};
const summary=(c:PocketCommitment)=>`Première échéance : ${c.firstDue}\nToutes les ${c.interval} ${rhythmLabel[c.frequency]}\nFin : ${c.endDate??'Sans date de fin'}`;
const money=(cents:number|null)=>cents===null?'Aucun tarif à cette date':(cents/100).toFixed(2)+' €';
export function describePocketSchedule(pocket:Pocket,next:PocketCommitment,patch:PocketSchedulePatch){
 const before=(pocket.commitment?summary(pocket.commitment):'Aucun engagement daté ; budget existant : '+money(pocket.budgetCents??null))+(patch.rate_date?'\nTarif au '+patch.rate_date+' : '+money(pocket.commitment?commitmentRate(pocket.commitment,patch.rate_date):pocket.budgetCents??null):'');
 const after=summary(next)+(patch.rate_date?'\nTarif effectif au '+patch.rate_date+' : '+money(patch.rate_cents!)+' (autres tarifs conservés)':'\nTarifs conservés')+'\nAucun paiement ni virement.';
 return {before,after};
}
