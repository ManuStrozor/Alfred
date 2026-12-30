import { SqliteAlfredRepository, type SqliteDb } from '../../src/data/sqliteRepository.ts';
import { resolveEnvelope, reassign } from '../../src/data/envelopes.ts';
import { reservationView } from '../../src/data/reservation.ts';
import { assertCents } from '../../src/domain/money.ts';
import { assertCivilDate } from '../../src/domain/dates.ts';
import { DemoConsentExpired,fictitiousBank,checkStatement,DEMO_ACCOUNT,DEMO_POCKET,EXTERNAL,SOURCE,type ReadOnlyBankAdapter } from './fictitiousBank.ts';
import type {Transaction} from '../../src/domain/types.ts';
const CONN='demo:permission';
type Meta={status:'active'|'revoked'|'error'|'expired';pending:number|null;day:string;revision:number;last:string|null;balance:number|null};
export type DemoAction='connect'|'sync'|'purchase'|'failure'|'revoke'|'reset'|'expire';
/** Only instantiated with the separate demonstration DB. Never target alfred-jalon1.db. */
export class DemoBankStore extends SqliteAlfredRepository {
 private conn:SqliteDb; private adapter:ReadOnlyBankAdapter;
 constructor(conn:SqliteDb,adapter:ReadOnlyBankAdapter=fictitiousBank){super(conn);this.conn=conn;this.adapter=adapter;}
 async prepare(){
   await this.migrate();
   await this.conn.execAsync('CREATE TABLE IF NOT EXISTS demo_snapshot(connection_id TEXT PRIMARY KEY REFERENCES bank_connections(id), day TEXT NOT NULL, revision INTEGER NOT NULL, last_sync TEXT, booked_balance INTEGER)');
   const columns=await this.conn.getAllAsync<{name:string}>('PRAGMA table_info(demo_snapshot)');
   if(!columns.some(c=>c.name==='pending_revision'))await this.conn.execAsync('ALTER TABLE demo_snapshot ADD COLUMN pending_revision INTEGER');

 }
 private async meta(){
   return (await this.conn.getAllAsync<Meta>('SELECT b.status,m.pending_revision AS pending,m.day,m.revision,m.last_sync AS last,m.booked_balance AS balance FROM bank_connections b JOIN demo_snapshot m ON m.connection_id=b.id WHERE b.id=?',[CONN]))[0]??null;
 }
 async view(){
   const meta=await this.meta(), data=await this.loadAll();
   const v=meta?.revision?reservationView(data,DEMO_ACCOUNT,meta.day):null;
   return {meta, real:v?.real??null, reserve:v?.totalReservedCents??null, available:v?.unallocatedCents??null, transactions:data.transactions.filter(t=>t.accountId===DEMO_ACCOUNT)};
 }
 async classify(id:string,assign:boolean) {
   const meta=await this.meta();if(!meta?.revision)throw Error('Pas de relevé.');
   await reassign(this,DEMO_ACCOUNT,id,assign?DEMO_POCKET:null,meta.day);
 }
 async perform(action:DemoAction,day:string):Promise<number>{
   assertCivilDate(day);const at=new Date().toISOString();
   if(action==='reset'){
     // This database is isolated; target only known fixture keys, never other rows.
     await this.conn.withTransactionAsync(async()=>{
       for(const [q,id] of [
        ['DELETE FROM pocket_assignments WHERE transaction_id IN (SELECT id FROM transactions WHERE account_id=?)',DEMO_ACCOUNT],
        ['DELETE FROM transactions WHERE account_id=?',DEMO_ACCOUNT],['DELETE FROM pocket_allocations WHERE pocket_id=?',DEMO_POCKET],
        ['DELETE FROM pockets WHERE id=?',DEMO_POCKET],['DELETE FROM bank_account_links WHERE connection_id=?',CONN],
        ['DELETE FROM accounts WHERE id=?',DEMO_ACCOUNT],['DELETE FROM demo_snapshot WHERE connection_id=?',CONN],
        ['DELETE FROM bank_connections WHERE id=?',CONN]] as const)await this.conn.runAsync(q,[id]);
     });return 0;
   }
   if(action==='connect'){
     await this.conn.withTransactionAsync(async()=>{
       if(!await this.meta()){
         await this.conn.runAsync('INSERT INTO bank_connections(id,provider,institution,status,created_at,updated_at) VALUES(?,?,?,?,?,?)',[CONN,SOURCE,'Banque fictive','active',at,at]);
         await this.conn.runAsync('INSERT INTO demo_snapshot(connection_id,day,revision) VALUES(?,?,0)',[CONN,day]);
       }else await this.conn.runAsync("UPDATE bank_connections SET status='active',updated_at=? WHERE id=?",[at,CONN]);
     });return 0;
   }
   if(action==='revoke'){await this.conn.runAsync("UPDATE bank_connections SET status='revoked',updated_at=? WHERE id=?",[at,CONN]);return 0;}
   const linked=await this.meta();if(!linked||linked.status==='revoked'||linked.status==='expired')throw Error('La lecture n’est pas autorisée.');
   if(action==='expire'&&(!linked.revision||linked.revision>=3))throw Error('Ce scénario nécessite un relevé de référence.');
   const revision=action==='expire'?linked.revision+1:(linked.pending??(action==='purchase'?Math.max(linked.revision,2):Math.max(1,linked.revision)));
   if(action==='purchase'&&!linked.revision)throw Error('Synchronise le premier relevé.');
   let count=0;
   try{
    if(action==='failure')throw Error('Panne simulée de la banque fictive.');
    const statement=await this.adapter.read(linked.day,revision,action==='expire');checkStatement(statement,linked.day,revision);
    await this.conn.withTransactionAsync(async()=>{
      const current=await this.meta();
      if(!current||current.status==='revoked'||current.status==='expired'||current.revision>revision||current.day!==linked.day)throw Error('Autorisation ou relevé modifié. Actualise à nouveau.');
      if(!current.revision){
        const opening=assertCents(statement.entries.reduce((n,e)=>assertCents(n-e.cents),statement.balance));
        await this.insertAccount({id:DEMO_ACCOUNT,name:'Compte démo',type:'checking',currency:'EUR',institution:'Banque fictive',openingBalanceCents:opening,openingDate:linked.day,savingsRules:[]});
        await this.conn.runAsync('INSERT INTO bank_account_links(connection_id,external_account_id,account_id) VALUES(?,?,?)',[CONN,EXTERNAL,DEMO_ACCOUNT]);
        await this.insertPocket({id:DEMO_POCKET,name:'Courses',color:'#146047',accountId:DEMO_ACCOUNT,budgetFrequency:'once',budgetCents:20000,merchantPatterns:['Alimentaire','Carrefour']});
        await this.insertAllocation({id:'demo:initial-budget',pocketId:DEMO_POCKET,date:linked.day,amountCents:20000,source:'manual'});
      }
      const d=await this.loadAll();
      const known=d.transactions.filter(t=>t.accountId===DEMO_ACCOUNT);
      if(known.some(t=>!statement.entries.some(e=>e.externalId===t.externalId)))throw Error('Relevé incomplet : aucune opération supprimée.');
      for(const e of statement.entries) {
        const previous=known.find(t=>t.externalId===e.externalId);
        if(previous){
          if(previous.date!==e.day||previous.amountCents!==e.cents||previous.label!==e.label||previous.categoryId!==e.category)throw Error('Opération modifiée : ancien relevé conservé.');
          continue; // Never overwrite the user's local category/pocket choice.
        }
        const match=e.cents<0?resolveEnvelope(d.pockets,DEMO_ACCOUNT,e.label,e.category,'auto').id:null;
        const tx:Transaction={id:'demo:tx:'+e.externalId,accountId:DEMO_ACCOUNT,externalId:e.externalId,status:'booked',source:'bank',date:e.day,label:e.label,categoryId:e.category,amountCents:e.cents,pocketAssignments:match?[{pocketId:match,amountCents:-e.cents}]:[]};
        await this.insertTransaction(tx);d.transactions.push(tx);count++;
      }
      if(reservationView(d,DEMO_ACCOUNT,linked.day).real!==statement.balance)throw Error('Solde incohérent : ancien relevé conservé.');
      await this.conn.runAsync('UPDATE demo_snapshot SET pending_revision=NULL,revision=?,last_sync=?,booked_balance=? WHERE connection_id=?',[revision,at,statement.balance,CONN]);
      await this.conn.runAsync("UPDATE bank_connections SET status='active',updated_at=? WHERE id=?",[at,CONN]);
    });
   }catch(e){
     if(e instanceof DemoConsentExpired){
       await this.conn.withTransactionAsync(async()=>{
         const current=await this.meta();if(!current||current.status==='revoked'||current.revision!==linked.revision)return;
         await this.conn.runAsync('UPDATE demo_snapshot SET pending_revision=? WHERE connection_id=?',[revision,CONN]);
         await this.conn.runAsync("UPDATE bank_connections SET status='expired',updated_at=? WHERE id=?",[at,CONN]);
       });throw e;
     }
     await this.conn.runAsync("UPDATE bank_connections SET status='error',updated_at=? WHERE id=? AND status NOT IN ('revoked','expired')",[at,CONN]);throw e;
   }
   return count;
 }
}
export async function openDemoBank(){
 const SQLite=await import('expo-sqlite');
 const store=new DemoBankStore(await SQLite.openDatabaseAsync('alfred-banque-fictive-j5a.db') as unknown as SqliteDb);
 await store.prepare();return store;
}
