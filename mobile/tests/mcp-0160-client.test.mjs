import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Native consent is bound to the exact selected transport before accessing the encrypted association or relay',()=>{
 const source=read('native/direct/AlfredDirectPackage.java'),routing=read('native/direct/DirectTransport.java');
 const method=name=>{const start=source.indexOf('@ReactMethod public void '+name+'(');assert.ok(start>=0,name);const end=source.indexOf('@ReactMethod public void ',start+1);return source.slice(start,end<0?undefined:end)};
 for(const name of ['publishScoped','publishAutomatic','sharingConfiguration','setSharingScope','stopAutomaticSharing','stopBackgroundSharing','pauseAutomaticSharing','ownerStatus','enrollOwner','prepareEnrollment','activateEnrollment','inspectOwnerAuthorization','decideOwnerAuthorization','pairOwner','resetOwnerPair','readCommand','validateCommand','validateBatchCommand','commandReceipt','commandBatchReceipt','disconnectMcp','finishRevokedAssociation']){
  const body=method(name),expected={publishScoped:'enableBackground',publishAutomatic:'background',pauseAutomaticSharing:'review'}[name];
  assert.ok(body.split('){')[0].endsWith('String expected'+(expected?',boolean '+expected:'')+',Promise promise'),name+' exact expected transport');assert.match(body,/requireSelected\(expected\)/);
  const selectedAt=body.indexOf('requireSelected(expected)'),access=body.search(/stored\(|deviceRequest\(|request\(/);if(access>=0)assert.ok(selectedAt<access||body.slice(access).startsWith('stored(requireSelected(expected))'),name+' checks transport before access');
 }
 assert.match(source,/target=requireSelected\(expected\)[\s\S]*target\.verifyPairCode\(code,Module::unb64\)[\s\S]*request\(target,"claim",new JSONObject\(\)\.put\("pair",parts\[1\]\)\.put\("claim",parts\[2\]\),null\)/);
 assert.match(source,/HttpsURLConnection c=\(HttpsURLConnection\)target\.endpoint\(op\)\.openConnection\(\)/);
 assert.match(source,/c\.setInstanceFollowRedirects\(false\)/);assert.doesNotMatch(source,/new URL\(/);
 assert.match(routing,/case "claim":case "publish":case "commands":case "receipt":case "disconnect":/);
 assert.match(source,/target\.checkStored\(data\.getString\("service"\)\);\s*return request\(target,op,body,credential\)/);
 assert.doesNotMatch(source,/@ReactMethod public void (?:publish|pair|disconnect|selectService|forgetLocal)\(/);
});

test('Definitive mode uses the exact existing MCP slot and never reads, migrates or deletes the legacy association',()=>{
 const source=read('native/direct/AlfredDirectPackage.java'),routing=read('native/direct/DirectTransport.java');
 assert.doesNotMatch(routing,/alfred-chatgpt-relay|ALFRED1|LEGACY\(/);
 assert.match(routing,/MCP\("mcp","ALFRED2","https:\/\/alfred-mcp\.manustrozor\.workers\.dev\/v1\/","sealed_mcp","AlfredDirectAssociationMcpV1"\)/);
 assert.match(routing,/if\(raw==null\|\|"legacy"\.equals\(raw\)\|\|"mcp"\.equals\(raw\)\)return MCP/);
 assert.match(source,/target\.checkStored\(association\.has\("service"\)\?association\.getString\("service"\):null\);\s*association\.put\("service",target\.id\)/);
 assert.match(source,/prefs\.getString\(target\.slot,null\)/);assert.match(source,/prefs\.edit\(\)\.putString\(target\.slot/);assert.match(source,/prefs\.edit\(\)\.remove\(target\.slot\)[\s\S]*edit.commit\(\)/);assert.match(source,/ks\.deleteEntry\(target\.alias\)/);
 assert.match(source,/prefs.contains\("sealed"\)/);
 assert.doesNotMatch(source,/(?:getString|remove|putString)\("sealed"[,)]|AlfredDirectAssociationV1|putString\(SERVICE/);
 assert.match(source,/DEVICE_SLOT="sealed_mcp_owner",DEVICE_ALIAS="AlfredMcpOwnerDeviceV1"/);
 assert.match(source,/private void readyToPublish\(JSONObject data\)[\s\S]*data\.has\("applying_command"\)[\s\S]*flushReceipts\(data\)/);
 assert.doesNotMatch(source,/SQLite|deleteDatabase|removeCreated|enablebanking/);
 assert.match(source,/enableBackground&&\(!enableAuto\|\|!requested.has\("familles"\)\)/);
 assert.match(source,/if\(backgroundRun&&!backgroundGranted\(target,data\)\)\{promise.resolve\(false\);return;\}/);
 const local=read('src/data/localRefresh.ts');assert.match(local,/refreshAndAccess<T>\(action:[^\n]*this.enqueue\(async\(\)=>action\(await this.read\(\),this.repo\)\)/);
 const j=read('JalonDeux.tsx');assert.match(j,/lane\.refreshAndAccess\(async fresh=>\{if\(lifecycle.current!==lane\|\|fresh.day!==today\(\)\)throw Error\([^)]*\);return publishChatGptRich\(fresh,scope,service,accounts,automatic,background\);\}\)/);assert.match(j,/validateChatGptCommand\(fresh,scope,cmd,true,service,batchCapable,publication\)/);
});
