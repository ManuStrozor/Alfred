import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bankFetch} from '../src/data/privateBankTransport.ts';

test('0.15.1: a mobile timeout releases even if transport ignores abort',async()=>{
 let signal;
 const pending=bankFetch('https://invalid.example/',{},20,1024,async(_url,init)=>{signal=init.signal;return new Promise(()=>{});});
 await assert.rejects(pending,/TIMEOUT/);assert.equal(signal.aborted,true);
});
test('0.15.1: client rejects oversized headers and streamed bodies without parsing partial data',async()=>{
 let signal;
 await assert.rejects(bankFetch('https://invalid.example/',{},1000,8,async(_url,init)=>{signal=init.signal;return new Response('{}',{headers:{'content-length':'100'}});}),/VOLUME/);
 assert.equal(signal.aborted,true);
 const stream=new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('{"v":"1234567890"}'));c.close();}});
 await assert.rejects(bankFetch('https://invalid.example/',{},1000,8,async()=>new Response(stream)),/VOLUME/);
 const result=await bankFetch('https://invalid.example/',{},1000,32,async()=>Response.json({ok:true}));
 assert.deepEqual(result,{ok:true,status:200,data:{ok:true}});
});
test('0.15.1: native receipt outbox and applying guard are connected to the JS consent flow',()=>{
 // Source-level architecture contract; native Keystore/process crash behavior
 // must also be exercised on an Android emulator or device.
 const java=readFileSync(new URL('../native/direct/AlfredDirectPackage.java',import.meta.url),'utf8');
 const connector=readFileSync(new URL('../src/design/ChatGptConnector.tsx',import.meta.url),'utf8');
 const read=java.slice(java.indexOf('@ReactMethod public void readCommand'),java.indexOf('@ReactMethod public void validateCommand'));
 assert.ok(read.indexOf('flushReceipts(data)')<read.indexOf('request(data,"commands"'));
 assert.match(read,/data.has\("applying_command"\)[\s\S]*recordReceipt\(data,id,"unknown"\)/);
 assert.match(java,/receipt_outbox[\s\S]*request\(data,"receipt"[\s\S]*put\("receipt_outbox",next\)/);
 assert.match(java,/applying_command"\)\)&&"conflict"\.equals\(status\)\?"unknown":status/);
 assert.match(connector,/snapshot.day!==parisBudgetDay\(\)\|\|cmd.expires<=Date.now\(\)/);
 assert.match(connector,/receipt.status==='unknown'/);
});
test('0.15.1: widget failures propagate and stale projection is guarded by persisted tombstone',()=>{
 const store=readFileSync(new URL('../native/widget/DonutWidgetStore.java',import.meta.url),'utf8');
 const provider=readFileSync(new URL('../native/widget/DonutWidgetProvider.java',import.meta.url),'utf8');
 const native=readFileSync(new URL('../native/widget/AlfredWidgetPackage.java',import.meta.url),'utf8');
 const bridge=readFileSync(new URL('../src/design/WidgetBridge.ts',import.meta.url),'utf8');
 assert.match(store,/remove\("projection"\)[\s\S]*putLong\("invalidated_revision",watermark\)\.commit\(\)/);
 assert.match(store,/revision"\)<=prefs\(c\)\.getLong\("invalidated_revision",0\)/);
 assert.match(provider,/catch\(Exception ignored\)\{blank\(c,m,id\);return false;\}/);
 assert.match(native,/promise.resolve\(stored&&rendered\)/);
 assert.match(bridge,/native.invalidate\(nextRevision\(\)\)===true/);
 assert.equal((bridge.match(/if\(!native\)return Platform.OS!=='android';/g)??[]).length,2);
});

test('0.15.1: published generic taxonomy stays identical at the Site read boundary',async()=>{
 const {operationCategoryGroups}=await import('../src/data/operationMatching.ts');
 const {richRead}=await import('../../chatgpt-mcp/relay/contracts/worker/rich.js');
 const categories=operationCategoryGroups.flatMap(([,items])=>items);
 const p={comptes:[{ref:'C1'}],scope:{libelles:false},historique:{},operations:[...categories,'Personne fictive'].map((categorie,i)=>({ref:'O'+(i+1),compte:'C1',categorie}))};
 const first=richRead('consulter_operations',{offset:0},p,{}),second=richRead('consulter_operations',{offset:25},p,{});
 assert.deepEqual([...first.donnees,...second.donnees].map(x=>x.categorie),[...categories,null]);
});
