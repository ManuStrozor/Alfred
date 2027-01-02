import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {LiveRepository} from '../src/data/liveBank.ts';
import {availableAutomaticBank,automaticBankStateValid,officialBankPackage,selectedNotificationBanks} from '../src/data/automaticBankPolicy.ts';
import {executeNotificationBankRead} from '../src/data/notificationBankExecution.ts';
import {BankSyncCancelled,runWithBankSecurityCleanup} from '../src/data/bankSync.ts';
import {parisBudgetDay} from '../src/data/localRefresh.ts';
const key='A'.repeat(43),second='B'.repeat(43),third='C'.repeat(43),day=parisBudgetDay(),observedAt=new Date().toISOString();
const connection=(institution,key,overrides={})=>({institution,status:'active',until:Date.now()+3600000,accounts:[{key,label:institution,currency:'EUR'}],...overrides});
const revolut=connection('Revolut',key),trade=connection('Trade Republic',second),lcl=connection('LCL',third);
const revPkg='com.revolut.revolut',tradePkg='de.traderepublic.app',lclPkg='fr.lcl.android.customerarea';
const state=()=>({enabled:true,access:true,installed:[revPkg,tradePkg,lclPkg],selections:[{institution:'Revolut',packageId:revPkg},{institution:'Trade Republic',packageId:tradePkg}]});
const pair={origin:'https://test.workers.dev',token:'A'.repeat(43)};
function makeStatement(args){return {key:args.key,currency:'EUR',institution:args.institution,accountName:args.institution,from:args.from,asOf:day,balance:12300,entries:[],balanceKind:'available',balanceType:'ITAV',observedAt,pendingRead:{status:'complete',observedAt,rows:[]}};}
async function fixture(){const db=new DatabaseSync(':memory:'),adapter={execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async f=>{db.exec('BEGIN');try{await f();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}},r=new LiveRepository(adapter);await r.enableLive();const calls=[];let current=state();const d={signalState:async()=>current,pair:async()=>pair,hasPendingReturn:async()=>false,cancelled:async()=>false,request:async(p,action,args)=>{calls.push({action,args});return action==='status'?{protocol:2,connections:[revolut,trade,lcl],pending:null}:makeStatement(args);},localAccess:fn=>fn(r),commit:async(s,guard)=>{if(await guard())throw new BankSyncCancelled();return r.importStatement(s);},commitHistory:async(s,mode,guard)=>{if(await guard())throw new BankSyncCancelled();return r.importHistorical(s,mode);}};return {r,calls,d,setState:s=>current=s};}
test('mapping officiel exact, installations limitées et sélection par banque',()=>{
 assert.equal(officialBankPackage('REVOLUT Bank UAB'),revPkg);assert.equal(officialBankPackage('Trade Republic'),tradePkg);assert.equal(officialBankPackage('LCL - Le Crédit Lyonnais'),lclPkg);assert.equal(officialBankPackage('Revolut Business'),undefined);assert.equal(officialBankPackage('Faux Revolut'),undefined);
 assert.equal(automaticBankStateValid(state()),true);assert.equal(automaticBankStateValid({...state(),selections:[{institution:'Revolut',packageId:lclPkg}]}),false);
 assert.ok(availableAutomaticBank(revolut,{...state(),installed:[]}).reason);assert.ok(availableAutomaticBank({...revolut,until:Date.now()-1},state()).reason);
 assert.deepEqual(selectedNotificationBanks([revolut,trade,lcl],state(),[revPkg,'fake.pkg']),[revolut]);
 assert.deepEqual(selectedNotificationBanks([revolut,trade,lcl],{...state(),access:false},[revPkg]),[]);
 assert.deepEqual(selectedNotificationBanks([revolut,trade,lcl],state(),[lclPkg]),[]);
});
test('signal sélectionné actualise uniquement cette banque avec le véritable import SQLite, même zéro nouvelle ligne',async()=>{
 const {r,calls,d}=await fixture();assert.equal(await executeNotificationBankRead([revPkg,revPkg],d),'success');assert.deepEqual(calls.map(c=>c.action),['status','sync']);assert.equal(calls[1].args.institution,'Revolut');assert.equal(calls[1].args.pendingVersion,1);assert.equal(calls[1].args.protocol,2);
 const data=await r.loadAll();assert.equal(data.accounts.length,1);assert.equal(data.bankBalanceReferences['eb:'+key].amountCents,12300);
 assert.equal(await executeNotificationBankRead([revPkg],d),'retry');assert.deepEqual(calls.map(c=>c.action),['status','sync','status'],'cooldown per account prevents read after notification');
 assert.equal(await executeNotificationBankRead([tradePkg],d),'success');assert.equal(calls.at(-1).args.institution,'Trade Republic');assert.equal((await r.loadAll()).accounts.length,2);
});
test('autorisation/opt-in/app/pair/consent invalides empêchent la lecture',async()=>{
 const {d,calls,setState}=await fixture();for(const invalid of [{...state(),enabled:false},{...state(),access:false},{...state(),installed:[]}]){setState(invalid);assert.equal(await executeNotificationBankRead([revPkg],d),'cancelled');}
 setState(state());assert.equal(await executeNotificationBankRead([lclPkg],d),'cancelled');assert.equal(calls.length,0);
 const missing={...d,pair:async()=>null};assert.equal(await executeNotificationBankRead([revPkg],missing),'cancelled');assert.equal(calls.length,0);
 assert.equal(await executeNotificationBankRead([revPkg],{...d,hasPendingReturn:async()=>true}),'cancelled');assert.equal(calls.length,0);
 assert.equal(await executeNotificationBankRead([revPkg],{...d,request:async(p,action)=>{assert.equal(action,'status');return {protocol:2,connections:[revolut],pending:{institution:'Revolut',ready:false}};}}),'cancelled');
 assert.equal(await executeNotificationBankRead([revPkg],{...d,request:async(p,action)=>{assert.equal(action,'status');return {protocol:2,connections:[{...revolut,status:'expired'}],pending:null};}}),'cancelled');
});
test('désactivation durant réponse réseau ou attente de transaction refuse l’import; erreurs réseau distinctes des données partielles',async()=>{
 const {d,r,setState}=await fixture(),original=d.request;
 assert.equal(await executeNotificationBankRead([revPkg],{...d,request:async(p,action,args)=>{const response=await original(p,action,args);if(action==='sync')setState({...state(),access:false});return response;}}),'cancelled');assert.equal((await r.loadAll()).accounts.length,0);
 const x=await fixture();assert.equal(await executeNotificationBankRead([revPkg],{...x.d,commit:async(s,guard)=>{x.setState({...state(),enabled:false});if(await guard())throw new BankSyncCancelled();throw Error('unexpected');}}),'cancelled');assert.equal((await x.r.loadAll()).accounts.length,0);
 const disconnected=await fixture();assert.equal(await executeNotificationBankRead([revPkg],{...disconnected.d,request:async(p,action,args)=>{const response=await disconnected.d.request(p,action,args);if(action==='sync')disconnected.setState({...state(),selections:state().selections.filter(x=>x.institution!=='Revolut')});return response;}}),'cancelled');assert.equal((await disconnected.r.loadAll()).accounts.length,0);
 const forgotten=await fixture();let activePair=pair;assert.equal(await executeNotificationBankRead([revPkg],{...forgotten.d,pair:async()=>activePair,request:async(p,action,args)=>{const response=await forgotten.d.request(p,action,args);if(action==='sync')activePair=null;return response;}}),'cancelled');assert.equal((await forgotten.r.loadAll()).accounts.length,0);
 const n=await fixture(),request=n.d.request;assert.equal(await executeNotificationBankRead([revPkg],{...n.d,request:async(p,action,args)=>{if(action==='sync')throw Error('Lecture indisponible (NETWORK)');return request(p,action,args);}}),'retry');assert.equal((await n.r.loadAll()).accounts.length,0);
 const warn=await fixture();assert.equal(await executeNotificationBankRead([revPkg],{...warn.d,request:async(p,action,args)=>action==='status'?warn.d.request(p,action,args):({...makeStatement(args),pendingRead:{status:'unavailable',observedAt,reason:'unavailable'}})}),'cancelled','partial warning is not publication success');assert.equal((await warn.r.loadAll()).accounts.length,1,'verified booked import remains valid');
});
test('Android privacy: listener reads only package identifier, explicit opt-in/access, exact package visibility; manual and headless share sync and lock',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),listener=read('native/banknotifications/AlfredBankNotificationListener.java'),plugin=read('plugins/withAlfredBankNotifications.js'),panel=read('LiveBankPanel.tsx'),ui=read('src/design/AutomaticBankSyncPanel.tsx'),runner=read('src/data/notificationBankSync.ts'),shared=read('src/data/bankSync.ts');
 assert.match(listener,/posted.getPackageName\(\)/);assert.doesNotMatch(listener,/getNotification\(|getExtras\(|getActiveNotifications\(|getTitle\(|getText\(|\.extras\b/);assert.match(listener,/packageAllowed\(this,packageId\)/);assert.match(listener,/enqueueBankNotification\(this,packageId\)/);
 assert.match(plugin,/android.permission.BIND_NOTIFICATION_LISTENER_SERVICE/);assert.doesNotMatch(plugin,/QUERY_ALL_PACKAGES|uses-permission/);assert.match(plugin,/query.package/);
 assert.match(panel,/<AutomaticBankSyncPanel connections=\{connections\}/);assert.match(ui,/Sur notification bancaire/);assert.match(ui,/Autoriser dans Android/);assert.match(ui,/configureAutomaticBanks\(enabled,/);
 assert.match(panel,/runWithBankSecurityCleanup\(fn,withBankSync,cancelAutomatic,/);assert.match(panel,/removeAutomaticBankSelection\(b.institution\)/);assert.match(panel,/synchronizeBankConnections\(bs,p,/);assert.match(runner,/withBankSync\(\(\)=>executeNotificationBankRead/);assert.match(runner,/ctx.mutate\(async r=>\{if\(await cancelled\(\)\)/);assert.match(shared,/claimBankRead\(a.key\)/);assert.match(shared,/historyIfBalanceUnavailable/);
});

test('révoquer ou oublier reste possible malgré un réglage auto défaillant : tentative avant verrou, action unique, re-vérification et avertissement',async()=>{
 const calls=[],warnings=[];let finishRead;const reading=new Promise(resolve=>{finishRead=resolve;});
 const serialize=async fn=>{calls.push('wait-lock');await reading;calls.push('locked');return fn();};
 let attempts=0;const action=runWithBankSecurityCleanup(async()=>{calls.push('revoke');return 'done';},serialize,async()=>{calls.push('stop');if(++attempts===1)throw Error('prefs');},m=>warnings.push(m));
 await Promise.resolve();await Promise.resolve();assert.deepEqual(calls,['stop','wait-lock']);finishRead();assert.equal(await action,'done');assert.deepEqual(calls,['stop','wait-lock','locked','revoke','stop']);assert.match(warnings[0],/arrêt local a ensuite été confirmé/);
 const failed=[],messages=[];assert.equal(await runWithBankSecurityCleanup(async()=>{failed.push('forget');return true;},fn=>fn(),async()=>{failed.push('stop');throw Error('prefs');},m=>messages.push(m)),true);assert.deepEqual(failed,['stop','forget','stop']);assert.match(messages[0],/arrêt de la synchronisation automatique n’a pas été confirmé/);assert.match(messages[0],/paramètres Android/);
 const clean=[];assert.equal(await runWithBankSecurityCleanup(async()=>{clean.push('revoke');return true;},fn=>fn(),async()=>{clean.push('stop');},()=>assert.fail('avertissement inattendu')),true);assert.deepEqual(clean,['stop','revoke']);
 const rejected=[];await assert.rejects(runWithBankSecurityCleanup(async()=>{rejected.push('revoke');throw Error('remote');},fn=>fn(),async()=>{rejected.push('stop');throw Error('prefs');}),/remote/);assert.deepEqual(rejected,['stop','revoke','stop'],'remote mutation is never replayed');
});
