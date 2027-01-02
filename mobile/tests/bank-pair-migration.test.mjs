import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {appReturnOrigin,finalBankOrigin} from '../src/data/bankReturn.ts';
import {migrateBankPair} from '../src/data/bankPairMigration.ts';
const old={origin:appReturnOrigin,token:'A'.repeat(43)};
const connection={institution:'Banque fictive',status:'active',until:1,accounts:[{key:'synthetic-key'}]};
const state={protocol:2,pending:null,connections:[connection]};
test('exact new origin, original key, status only, pair written once after verified continuity',async()=>{
 let reads=0,writes=0;
 const r=await migrateBankPair(old,false,[connection],['synthetic-key','old-disconnected'],async p=>{reads++;assert.deepEqual(p,{...old,origin:finalBankOrigin});return state;},async p=>{writes++;assert.deepEqual(p,{...old,origin:finalBankOrigin});});
 assert.equal(reads,1);assert.equal(writes,1);assert.equal(r.state,state);assert.equal(old.origin,appReturnOrigin);
 // After old route disappears, local account IDs still establish a continuity gate.
 await migrateBankPair(old,false,[],['synthetic-key','old-disconnected'],async()=>state,async()=>{writes++;});
 assert.equal(writes,2);
});
test('pending, untrusted origin, missing accounts, malformed status and failure never replace pair',async()=>{
 let writes=0,reads=0;const save=async()=>{writes++;};
 const status=async()=>{reads++;return state;};
 await assert.rejects(migrateBankPair({...old,origin:'https://other.manustrozor.workers.dev'},false,[],[],status,save));
 await assert.rejects(migrateBankPair(old,true,[],[],status,save));
 assert.equal(reads,0);
 for(const bad of [{...state,pending:{}},{...state,connections:[]},{...state,connections:[{...connection,accounts:[{key:'other'}]}]},{...state,protocol:1},null]){
 await assert.rejects(migrateBankPair(old,false,[connection],['synthetic-key'],async()=>bad,save));
 }
 await assert.rejects(migrateBankPair(old,false,[],['synthetic-key'],async()=>({...state,connections:[]}),save));
 await assert.rejects(migrateBankPair(old,false,[],[],async()=>{throw Error('offline');},save));
 assert.equal(writes,0);
});
test('existing explicit Synchroniser entry only; no background migration or consent replay',()=>{
 const panel=readFileSync(new URL('../LiveBankPanel.tsx',import.meta.url),'utf8'),storage=readFileSync(new URL('../src/data/privateBank.ts',import.meta.url),'utf8');
 const block=panel.slice(panel.indexOf('const synchronizeManually='),panel.indexOf('const fetchCustom='));
 assert.match(block,/try\{bs=await refresh\(p\);\}catch/);
 assert.match(block,/migrateBankPair\(p,!!await savedBankReturn\(p.origin\),connections,keys,candidate=>request\(candidate,'status'\),savePair\)/);
 assert.match(block,/p=migrated.pair;pairing\(p\)/);assert.match(block,/syncAll\(bs,undefined,p\)/);assert.doesNotMatch(block,/forget\(|revoke\(/);
 assert.match(panel,/label="Synchroniser"[^\n]*synchronizeManually\(pair\)/);assert.equal((panel.match(/synchronizeManually\(pair\)/g)||[]).length,1);assert.doesNotMatch(panel,/Utiliser la nouvelle adresse Alfred/);
 assert.match(storage,/const slot='alfred.bank.private.v1'/);assert.match(storage,/SecureStore.setItemAsync\(slot,JSON.stringify\(p\)\)/);
});
