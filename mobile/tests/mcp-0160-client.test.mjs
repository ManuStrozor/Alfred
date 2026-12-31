import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Native consent is bound to the exact selected transport before accessing the encrypted association or relay',()=>{
 const source=read('native/direct/AlfredDirectPackage.java'),routing=read('native/direct/DirectTransport.java');
 const method=name=>{const start=source.indexOf('@ReactMethod public void '+name+'(');assert.ok(start>=0,name);const end=source.indexOf('@ReactMethod public void ',start+1);return source.slice(start,end<0?undefined:end)};
 for(const name of ['pair','publishScoped','publishAutomatic','sharingConfiguration','setSharingScope','stopAutomaticSharing','pauseAutomaticSharing','ownerStatus','enrollOwner','prepareEnrollment','activateEnrollment','inspectOwnerAuthorization','decideOwnerAuthorization','pairOwner','resetOwnerPair','readCommand','validateCommand','commandReceipt','disconnect','disconnectMcp','finishRevokedAssociation','forgetLocal']){
  const body=method(name);assert.match(body,/String expected(?:,boolean review)?,Promise promise/);assert.match(body,/requireSelected\(expected\)/);
 }
 assert.match(source,/target=requireSelected\(expected\)[\s\S]*target\.verifyPairCode\(code,Module::unb64\)[\s\S]*request\(target,"claim",new JSONObject\(\)\.put\("pair",parts\[1\]\)\.put\("claim",parts\[2\]\),null\)/);
 assert.match(source,/HttpsURLConnection c=\(HttpsURLConnection\)target\.endpoint\(op\)\.openConnection\(\)/);
 assert.match(source,/c\.setInstanceFollowRedirects\(false\)/);assert.doesNotMatch(source,/new URL\(/);
 assert.match(routing,/case "claim":case "publish":case "commands":case "receipt":case "disconnect":/);
 assert.match(source,/target\.checkStored\(data\.getString\("service"\)\);\s*return request\(target,op,body,credential\)/);
 assert.match(source,/publish\(String document,Promise promise\)[\s\S]*stored\(requireSelected\("legacy"\)\)/);
});

test('Migration retains both isolated encrypted slots and gates switch/revoke/forget on pending receipts, with no SQLite action',()=>{
 const source=read('native/direct/AlfredDirectPackage.java'),routing=read('native/direct/DirectTransport.java');
 assert.match(routing,/LEGACY\("legacy","ALFRED1","https:\/\/alfred-chatgpt-relay\.manustrozor\.workers\.dev\/v1\/","sealed","AlfredDirectAssociationV1"\)/);
 assert.match(routing,/MCP\("mcp","ALFRED2","https:\/\/alfred-mcp-relay\.manustrozor\.workers\.dev\/v1\/","sealed_mcp","AlfredDirectAssociationMcpV1"\)/);
 assert.match(source,/target\.checkStored\(association\.has\("service"\)\?association\.getString\("service"\):null\);\s*association\.put\("service",target\.id\)/);
 assert.match(source,/prefs\.getString\(target\.slot,null\)/);assert.match(source,/prefs\.edit\(\)\.putString\(target\.slot/);assert.match(source,/prefs\.edit\(\)\.remove\(target\.slot\)[\s\S]*edit.commit\(\)/);assert.match(source,/ks\.deleteEntry\(target\.alias\)/);
 const switchBody=source.slice(source.indexOf('@ReactMethod public void selectService'),source.indexOf('@ReactMethod public void pair(',source.indexOf('@ReactMethod public void selectService')));
 assert.match(switchBody,/!accessRevoked\(previous\)[\s\S]*stored\(previous\);if\(data!=null\)readyToPublish\(data\)[\s\S]*!accessRevoked\(target\)\)stored\(target\)[\s\S]*putString\(SERVICE,target\.id\)/);
 assert.doesNotMatch(switchBody,/clearAssociation|disconnect|saveAssociation|request\(/);
 assert.match(source,/private void readyToPublish\(JSONObject data\)[\s\S]*data\.has\("applying_command"\)[\s\S]*flushReceipts\(data\)/);
 assert.match(source,/public void disconnect\(String expected,Promise promise\)[\s\S]*readyToPublish\(data\)[\s\S]*request\(data,"disconnect"[\s\S]*clearAssociation\(\)/);
 assert.match(source,/public void forgetLocal\(String expected,Promise promise\)[\s\S]*target!=DirectTransport.LEGACY[\s\S]*if\(pending\(stored\(target\)\)\)throw new UserFailure/);
 assert.doesNotMatch(source,/SQLite|deleteDatabase|removeCreated|enablebanking/);
 const j=read('JalonDeux.tsx');assert.match(j,/publishChatGptRich\(await lifecycle.current.refresh\(\),scope,service,accounts,automatic\)/);assert.match(j,/validateChatGptCommand\(fresh,scope,cmd,true,service\)/);
});
