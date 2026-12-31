import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {createTestAccount,recordExpense} from '../src/data/reservation.ts';
import {budgetPrefs} from '../src/data/dailyBudget.ts';
import {parisBudgetDay} from '../src/data/localRefresh.ts';
import {addDays} from '../src/domain/dates.ts';
import {richSnapshot,defaultRichScope,sharingAccountIdentity,previewChange,displayText} from '../src/data/chatGptRich.ts';
import {sharingHistory,parseShareConfiguration,initialShareConfiguration,publishAutomaticSharing} from '../src/data/chatGptSharing.ts';
const now=new Date(),day=parisBudgetDay(now),prefs=budgetPrefs(null);
async function fixture(){
 const r=new MemoryAlfredRepository(),id=await createTestAccount(r,'Compte réel fictif 1234',100000,addDays(day,-100));
 await recordExpense(r,id,null,500,'Marchand exemple Carte 1234',addDays(day,-12),'op-1');
 const data=await r.loadAll();data.transactions[0].categoryId='Catégorie privée ABC';
 return {r,id,snapshot:{data,prefs,day}};
}
const scope={historique:90,libelles:false,epargne:false};
test('Dynamic history excludes redundant 365-day option, reports effective actual dates and caps, and hides nonexistent savings',async()=>{
 const {snapshot}=await fixture(),h=sharingHistory(snapshot,scope);
 assert.equal(h.available,13);assert.deepEqual(h.options.map(x=>x.value),[0,90]);assert.equal(h.from,addDays(day,-12));assert.equal(h.to,h.from);assert.equal(h.hasSavings,false);
 const many={...snapshot,data:{...snapshot.data,transactions:Array.from({length:300},(_,i)=>({...snapshot.data.transactions[0],id:'f'+i,date:addDays(day,-Math.floor(i/4))}))}};
 const h2=sharingHistory(many,scope);
 assert.equal(h2.opIncluded,300);assert.equal(h2.from,addDays(day,-62));assert.equal(h2.to,day);
 const oldest={...snapshot,data:{...snapshot.data,transactions:[...snapshot.data.transactions,{...snapshot.data.transactions[0],id:'old',date:addDays(day,-120)}]}};
 const h3=sharingHistory(oldest,scope);assert.deepEqual(h3.options.map(x=>x.value),[0,30,90,365]);assert.ok(h3.options[3].label.includes('Tout disponible'));
 assert.equal(sharingHistory(snapshot,{...scope,historique:0}).from,null);
 const savings={...snapshot.data.accounts[0],id:'test-saving-id',type:'regulated_savings',name:'Livret fictif'};
 const extended={...snapshot,data:{...snapshot.data,accounts:[...snapshot.data.accounts,savings]}};
 assert.equal(sharingHistory(extended,scope).hasSavings,true);
 assert.equal(sharingAccountIdentity(extended,scope),sharingAccountIdentity(snapshot,scope));
 assert.notEqual(sharingAccountIdentity(extended,{...scope,epargne:true}),sharingAccountIdentity(snapshot,{...scope,epargne:true}));
});
test('Masked custom categories have deterministic aliases, never raw values; an alias resolves only to the scoped local category',async()=>{
 const {snapshot}=await fixture(),p=richSnapshot(snapshot,scope,now),row=p.payload.operations[0];
 assert.equal(row.categorie,'Catégorie personnalisée 1');assert.doesNotMatch(p.json,/Catégorie privée ABC|Marchand exemple|Compte réel fictif|1234/);
 const cmd={id:'A'.repeat(22),base:now.getTime(),expires:Date.now()+600000,action:'classer_operation',target:row.ref,rule:'Besoins',category:'Catégorie personnalisée 1'};
 assert.match(previewChange(p,cmd).after,/Catégorie privée ABC/);
 assert.throws(()=>previewChange(p,{...cmd,category:'Catégorie personnalisée 999'}),/Catégorie masquée inconnue/);
 assert.doesNotMatch(displayText('Paiement carte 4321 · réf. 9999 · IBAN FR7612345678901234567890123'),/4321|9999|761234/);
});
test('Persistent sharing configuration parses only exact scope and acknowledged timestamps',()=>{
 const value={...initialShareConfiguration,scope,automatic:true,status:'ready',lastPublished:1234,publishedScope:scope};
 assert.deepEqual(parseShareConfiguration(JSON.stringify(value)),value);
 for(const invalid of [{...value,scope:{historique:400,libelles:false,epargne:false}},{...value,scope:{...scope,other:1}},{...value,lastPublished:-1},{...value,status:'invented'}])assert.throws(()=>parseShareConfiguration(JSON.stringify(invalid)));
});
function fake({service='mcp',association='active',pending=false,automatic=false,fail=false,approvedAccounts}={}){
 const calls=[],config={...initialShareConfiguration,scope,automatic,lastPublished:123,status:automatic?'ready':'off'};
 return {calls,config,connectionStatus:async()=>JSON.stringify({service,association,pending}),sharingConfiguration:async()=>JSON.stringify(config),
  pauseAutomaticSharing:async(s,review)=>{calls.push(['pause',s,review]);if(review){config.automatic=false;config.status='review'}else config.status='error';return true},
  publishAutomatic:async(json,proof,ids,s)=>{calls.push(['attempt',json,ids,s]);assert.equal(s,'mcp');if(approvedAccounts!==undefined&&approvedAccounts!==ids){config.automatic=false;config.status='review';return false;}if(fail)throw Error('offline');config.lastPublished=456;return true;}};
}
test('Auto events honor service, expiry, opt-in and receipts; mask suspends without network',async()=>{
 const {snapshot}=await fixture();
 for(const opts of [{service:'legacy',automatic:true},{automatic:false},{association:'expirée',automatic:true},{pending:true,automatic:true}]){
  const n=fake(opts);assert.equal(await publishAutomaticSharing(snapshot,n,now),false);assert.equal(n.calls.length,0);assert.equal(n.config.lastPublished,123);
 }
 const n=fake({automatic:true});
 assert.equal(await publishAutomaticSharing({...snapshot,prefs:{...prefs,hideAmounts:true}},n,now),false);assert.deepEqual(n.calls,[['pause','mcp',true]]);assert.equal(n.config.lastPublished,123);assert.equal(n.config.automatic,false);
});
test('Auto sends redacted data only under consent; transport rejection preserves last publication; new account disables local grant',async()=>{
 const {snapshot}=await fixture(),approvedAccounts=sharingAccountIdentity(snapshot,scope);
 const n=fake({automatic:true,approvedAccounts});
 assert.equal(await publishAutomaticSharing(snapshot,n,now),true);
 assert.equal(n.calls.length,1);assert.equal(n.config.lastPublished,456);assert.doesNotMatch(n.calls[0][1],/Catégorie privée ABC|Marchand exemple|Compte réel fictif|1234/);
 const f=fake({automatic:true,approvedAccounts,fail:true});await assert.rejects(()=>publishAutomaticSharing(snapshot,f,now),/offline/);assert.equal(f.config.lastPublished,123);assert.equal(f.config.status,'error');
 const added={...snapshot,data:{...snapshot.data,accounts:[...snapshot.data.accounts,{...snapshot.data.accounts[0],id:'test-new',name:'Nouveau compte'}]}};
 const g=fake({automatic:true,approvedAccounts});assert.equal(await publishAutomaticSharing(added,g,now),false);assert.equal(g.config.lastPublished,123);assert.equal(g.config.automatic,false);assert.equal(g.config.status,'review');
});
test('Native queue independently protects both service and exact durable account grant, no pending proposal is replaced by automatic publish',()=>{
 const src=readFileSync(new URL('../native/direct/AlfredDirectPackage.java',import.meta.url),'utf8'),j=readFileSync(new URL('../JalonDeux.tsx',import.meta.url),'utf8'),b=readFileSync(new URL('../LiveBankPanel.tsx',import.meta.url),'utf8');
 assert.match(src,/newSingleThreadExecutor/);assert.match(src,/autoGranted\(target,data\)/);assert.match(src,/auto_accounts"\)\.equals\(localDigest\(accounts\)\)/);
 assert.match(src,/localDigest\(proof\)\.equals\(data.optString\("rich_local_digest"\)\)/);
 assert.match(src,/failure\.status==423[\s\S]*putLong\(autoRetryKey\(target\),System.currentTimeMillis\(\)\+60000L\)/);
 assert.match(src,/if\(automatic\)body.put\("automatic",true\)/);
 assert.match(src,/requireActiveOwnerAssociation\(selected\(\)\);readyToPublish/);
 assert.match(src,/putString\(scopeKey\(target\),next.toString\(\)\)\.putBoolean\(autoKey\(target\),false\)/);
 assert.match(src,/setSharingState\(target,"off",true\);settleBeforeOwnerRevocation\(target\)/);
 assert.match(src,/deviceRequest\(target,"DELETE","access",null,requireOwner\(\)\)/);
 assert.match(j,/shareEvent===handledShareEvent.current\|\|saving\|\|pullRefreshing\|\|bankWorking\|\|autoFlight.current/);
 assert.match(j,/handledShareEvent.current=shareEvent;[\s\S]*fresh!==latestShareSnapshot.current[\s\S]*autoFlight.current=true[\s\S]*lane.access\(async\(\)=>/);
 assert.match(j,/if\(!bank\)\{setNotice\(message\);if\(share\)triggerShare/);
 assert.match(j,/Modification ChatGPT enregistrée. Aucun mouvement bancaire.',false,false/);
 assert.match(b,/if\(result.status==='success'\)onSuccessfulImport/);
});

test('Authoritative MCP access revocation is independent of receipt, applying marker, and decrypt failure; retired slot is explicitly acknowledged',()=>{
 const src=readFileSync(new URL('../native/direct/AlfredDirectPackage.java',import.meta.url),'utf8'),ui=readFileSync(new URL('../src/design/ChatGptConnector.tsx',import.meta.url),'utf8');
 const settle=src.slice(src.indexOf('private void settleBeforeOwnerRevocation'),src.indexOf('private JSONObject retiredStatus'));
 assert.match(settle,/!data.has\("applying_command"\)/);assert.match(settle,/outbox.length\(\)==1\)flushReceipts\(data\)/);assert.match(settle,/catch\(Exception unresolved\)/);
 const revoke=src.slice(src.indexOf('@ReactMethod public void disconnectMcp'),src.indexOf('@ReactMethod public void finishRevokedAssociation'));
 assert.match(revoke,/setSharingState\(target,"off",true\);settleBeforeOwnerRevocation\(target\);[\s\S]*deviceRequest\(target,"DELETE","access",null,requireOwner\(\)\)/);
 assert.doesNotMatch(revoke,/stored\(target\)|readyToPublish\(data\)/);
 assert.match(revoke,/markAccessRevoked\(relayRevoked\)[\s\S]*retained=!relayRevoked\|\|audit.getBoolean\("pending"\)[\s\S]*if\(!retained\)clearAssociation\(\)/);
 assert.match(src,/catch\(Exception unreadable\)\{result.put\("auditAvailable",false\).put\("uncertain",true\)[\s\S]*put\("pending",true\)/);
 assert.match(src,/finishRevokedAssociation[\s\S]*!accessRevoked\(target\)\|\|!prefs.getBoolean\(MCP_RELAY_REVOKED,false\)/);
 assert.match(ui,/association==='indisponible'[^]*service==='mcp'&&<Link label="Déconnecter"/);
});
