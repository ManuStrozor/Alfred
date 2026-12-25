import { SqliteAlfredRepository, type SqliteDb } from './sqliteRepository.ts';
import { assertCents } from '../domain/money.ts';
import { assertCivilDate } from '../domain/dates.ts';
import { resolveEnvelope } from './envelopes.ts';
import { reservationView } from './reservation.ts';
const keyRE=/^[\w-]{43}$/;
type Row={id:string;date:string;cents:number;label:string};
export type Statement={key:string;institution:string;accountName:string;currency:'EUR';from:string;asOf:string;balance:number;entries:Row[]};
export function checkStatement(x:Statement){
 if(!x||!keyRE.test(x.key)||x.currency!=='EUR'||typeof x.institution!=='string'||!x.institution||x.institution.length>180||typeof x.accountName!=='string'||!x.accountName||x.accountName.length>130||!Array.isArray(x.entries)||x.entries.length>3000)throw Error('Relevé incompatible.');
 assertCivilDate(x.from);assertCivilDate(x.asOf);assertCents(x.balance);if(x.from>x.asOf)throw Error('Période incohérente.');
 const seen=new Set<string>();for(const t of x.entries){assertCivilDate(t.date);assertCents(t.cents);if(!keyRE.test(t.id)||seen.has(t.id)||t.date<x.from||t.date>x.asOf||typeof t.label!=='string'||t.label.length>130)throw Error('Opération incompatible.');seen.add(t.id);}
}
export class LiveRepository extends SqliteAlfredRepository{
 private io:SqliteDb;
 constructor(io:SqliteDb){super(io);this.io=io;}
 async enableLive(){await this.migrate();await this.io.execAsync('CREATE TABLE IF NOT EXISTS mb_watermark(account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, since_day TEXT NOT NULL, latest_day TEXT NOT NULL)');}
 async since(key:string){
   if(!keyRE.test(key))throw Error('Compte invalide.');
   const v=(await this.io.getAllAsync<{since_day:string;latest_day:string}>('SELECT since_day,latest_day FROM mb_watermark WHERE account_id=?',['eb:'+key]))[0];
   if(!v)return undefined;const overlap=new Date(Date.parse(v.latest_day)-7*86400000).toISOString().slice(0,10);
   return overlap>v.since_day?overlap:v.since_day;
 }
 async importStatement(x:Statement){
   checkStatement(x);const id='eb:'+x.key;let count=0;
   await this.io.withTransactionAsync(async()=>{
    const d=await this.loadAll(), existing=d.accounts.find(a=>a.id===id);
    const watermark=(await this.io.getAllAsync<{since_day:string;latest_day:string}>('SELECT since_day,latest_day FROM mb_watermark WHERE account_id=?',[id]))[0];
    if(existing && (!watermark||watermark.latest_day>x.asOf||x.from>watermark.latest_day||existing.archivedAt))throw Error('Compte archivé ou relevé sans continuité. Ancien solde conservé.');
    const known=d.transactions.filter(t=>t.accountId===id);
    const next=new Set(x.entries.map(t=>t.id));
    if(known.some(t=>t.source==='bank'&&t.date>=x.from&&t.date<=x.asOf&&!next.has(t.externalId||'')))throw Error('Une opération connue manque au relevé. Rien n’a été modifié.');
    if(!existing){
      const opening=x.entries.reduce((n,t)=>assertCents(n-t.cents),x.balance);
      const account={id,name:x.accountName,type:'checking' as const,currency:'EUR',institution:x.institution,openingBalanceCents:opening,openingDate:x.from,savingsRules:[]};
      await this.insertAccount(account);d.accounts.push(account);
    }
    for(const entry of x.entries){
      const prior=known.find(t=>t.externalId===entry.id);
      if(prior){if(prior.date!==entry.date||prior.amountCents!==entry.cents)throw Error('Une opération bancaire a changé. Rien n’a été modifié.');continue;}
      if(known.some(t=>t.source!=='bank' && t.date===entry.date && t.amountCents===entry.cents))throw Error('Dépense manuelle potentiellement identique : vérifier avant import.');
      const pocket=entry.cents<0?resolveEnvelope(d.pockets,id,entry.label,'','auto').id:null;
      const t={id:'eb:'+x.key+':'+entry.id,accountId:id,date:entry.date,label:entry.label,amountCents:entry.cents,status:'booked' as const,source:'bank' as const,externalId:entry.id,pocketAssignments:pocket?[{pocketId:pocket,amountCents:-entry.cents}]:[]};
      await this.insertTransaction(t);d.transactions.push(t);count++;
    }
    if(reservationView(d,id,x.asOf).real!==x.balance)throw Error('Les opérations n’expliquent pas le solde de la banque. Dernier relevé conservé.');
    await this.io.runAsync('INSERT INTO mb_watermark(account_id,since_day,latest_day) VALUES(?,?,?) ON CONFLICT(account_id) DO UPDATE SET latest_day=excluded.latest_day',[id,x.from,x.asOf]);
   });return count;
 }
}
export async function openLiveRepository(){const SQLite=await import('expo-sqlite');const r=new LiveRepository(await SQLite.openDatabaseAsync('alfred-jalon1.db') as unknown as SqliteDb);await r.enableLive();return r;}
