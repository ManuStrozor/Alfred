import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('direct publication remains explicit, shares the canonical projection and refresh, retains mask and legacy backend',()=>{
 const ui=read('src/design/ChatGptConnector.tsx'),entry=read('JalonDeux.tsx');
 assert.match(ui,/chatGptProjection\(snapshot,accountId,new Date\(\)\)/);
 assert.match(ui,/direct\.publish\(JSON\.stringify\(chatGptProjection/);
 assert.doesNotMatch(ui,/label="Publier un résumé limité|label="Exporter un instantané JSON"/);
 assert.match(ui,/if\(locked\|\|masked\|\|association!=='active'\|\|inFlight.current\|\|!configLoaded\|\|!ownerReady\)return/);
 assert.match(ui,/if\(!richReview\|\|reviewRef.current!==richReview\|\|!start\(true,true\)\)return/);
 assert.doesNotMatch(entry,/publishChatGptAccount|publishChatGptSnapshot/);assert.match(entry,/publishChatGptRich\(await lifecycle.current.refresh\(\),scope,service,accounts,automatic\)/);
 assert.match(ui,/label=\{config.automatic\?[^\n]*'Publier sur ChatGPT'\} disabled=\{locked\|\|masked\|\|!ownerReady\|\|association!=='active'\}/);
 assert.match(ui,/secureTextEntry autoCorrect=\{false\}/);
 assert.match(ui,/setCode\(''\);setPanel\(null\)/);
});
test('native module: fixed TLS relay, claim secret and key separation, no logging, Keystore encrypted storage and strict expiry',()=>{
 const n=read('native/direct/AlfredDirectPackage.java'),c=read('native/direct/DirectCipher.java'),p=read('plugins/withAlfredExport.js'),transport=read('native/direct/DirectTransport.java');
 assert.match(transport,/https:\/\/alfred-chatgpt-relay\.manustrozor\.workers\.dev\/v1\//);
 assert.match(n,/c\.setInstanceFollowRedirects\(false\)/);
 assert.match(n,/AndroidKeyStore/);assert.match(n,/setKeySize\(256\)/);assert.match(n,/prefs\.edit\(\)\.putString\(target\.slot/);
 assert.match(n,/request\(target,"claim",new JSONObject\(\)\.put\("pair",parts\[1\]\)\.put\("claim",parts\[2\]\),null\)/);
 assert.match(n,/new SecureRandom\(\)/);assert.match(n,/rng\.nextBytes\(iv\)/);assert.match(n,/DirectCipher\.encrypt\(key,iv,raw,pair,generation,budgetDay\)/);
 assert.match(n,/request\(data,"publish",new JSONObject\(\)\.put\("pair",pair\)\.put\("envelope",envelope\),data\.getString\("token"\)\)/);
 assert.match(c,/ALFRED1\|/);assert.match(c,/AES\/GCM\/NoPadding/);
 assert.doesNotMatch(n,/Log\.|siwc_bypass|enablebanking|OAI-Sites-Authorization/);
 assert.match(p,/AlfredDirectPackage/);assert.match(p,/DirectCipher/);
});

test('la révocation distante ne peut pas être déclarée sur une erreur ; oubli local séparé',()=>{const n=read('native/direct/AlfredDirectPackage.java'),ui=read('src/design/ChatGptConnector.tsx');assert.match(n,/request\(data,"disconnect",new JSONObject\(\).put\("pair",data.getString\("pair"\)\),data.getString\("token"\)\);\s*clearAssociation/);assert.doesNotMatch(n,/e.status!=401&&e.status!=404/);assert.match(n,/forgetLocal\(String expected,Promise promise\)/);assert.match(ui,/Cette action retire uniquement la clé et le jeton du téléphone/);});
