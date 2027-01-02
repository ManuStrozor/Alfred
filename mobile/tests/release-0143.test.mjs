import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('direct publication remains explicit, shares the canonical projection and refresh, retains mask and definitive backend',()=>{
 const ui=read('src/design/ChatGptConnector.tsx'),entry=read('JalonDeux.tsx');
 assert.match(ui,/richSnapshot\(snapshot,scope,new Date\(\),true,await enrichedPublication\(\)\)/);
 assert.match(ui,/direct\.publishScoped\(p.json,p.proof,approvedAccounts,automatic,service,background&&automatic\)/);
 assert.match(ui,/snapshot.day!==parisBudgetDay\(\)\|\|stableUi\(snapshot.prefs\).hideAmounts/);
 assert.match(ui,/background=automatic&&backgroundReview/);assert.match(ui,/setPanel\(null\);setBackgroundReview\(false\)/);
 assert.match(ui,/publishRich\(review.scope,service,review.accountIdentity,automatic,background\)/);
 assert.doesNotMatch(ui,/publishChatGptSnapshot|selectService|alfred-demo-budget-mcp/);
 assert.doesNotMatch(ui,/label="Publier un résumé limité|label="Exporter un instantané JSON"/);
 assert.match(ui,/if\(locked\|\|masked\|\|stale\|\|association!=='active'\|\|inFlight.current\|\|!configLoaded\|\|!ownerReady\|\|!start\(true,true\)\)return/);
 assert.match(ui,/if\(!richReview\|\|reviewRef.current!==richReview\)return;[\s\S]*?if\(richReview.day!==parisBudgetDay\(\)\)[\s\S]*?if\(!start\(true,true\)\)return;/);
 assert.doesNotMatch(entry,/publishChatGptAccount|publishChatGptSnapshot/);assert.match(entry,/lane\.refreshAndAccess\(async fresh=>\{if\(lifecycle.current!==lane\|\|fresh.day!==today\(\)\)throw Error\([^)]*\);return publishChatGptRich\(fresh,scope,service,accounts,automatic,background\);\}\)/);
 assert.match(ui,/label=\{config.automatic\?[^\n]*'Publier sur ChatGPT'\} disabled=\{locked\|\|masked\|\|!ownerReady\|\|association!=='active'\}/);
 assert.match(ui,/secureTextEntry autoCorrect=\{false\}/);
 assert.match(ui,/setCode\(''\);setPanel\(null\)/);
});
test('native module: fixed TLS relay, claim secret and key separation, no logging, Keystore encrypted storage and strict expiry',()=>{
 const n=read('native/direct/AlfredDirectPackage.java'),c=read('native/direct/DirectCipher.java'),p=read('plugins/withAlfredDirect.js'),transport=read('native/direct/DirectTransport.java');
 assert.match(transport,/https:\/\/alfred-mcp\.manustrozor\.workers\.dev\/v1\//);
 assert.match(n,/c\.setInstanceFollowRedirects\(false\)/);
 assert.match(n,/AndroidKeyStore/);assert.match(n,/setKeySize\(256\)/);assert.match(n,/prefs\.edit\(\)\.putString\(target\.slot/);
 assert.match(n,/request\(target,"claim",new JSONObject\(\)\.put\("pair",parts\[1\]\)\.put\("claim",parts\[2\]\),null\)/);
 assert.match(n,/new SecureRandom\(\)/);assert.match(n,/rng\.nextBytes\(iv\)/);assert.match(n,/DirectCipher\.transform\(key,iv,raw,"ALFRED2\|"\+pair\+"\|"\+generation\+"\|"\+budgetDay,true\)/);
 assert.match(n,/request\(data,"publish",body,data\.getString\("token"\)\)/);
 assert.doesNotMatch(c,/ALFRED1/);assert.match(c,/AES\/GCM\/NoPadding/);
 assert.doesNotMatch(n,/Log\.|siwc_bypass|enablebanking|OAI-Sites-Authorization/);
 assert.match(p,/AlfredDirectPackage/);assert.match(p,/DirectCipher/);
});

test('la révocation distante reste confirmée séparément de tout retrait local',()=>{const n=read('native/direct/AlfredDirectPackage.java'),ui=read('src/design/ChatGptConnector.tsx');assert.match(n,/deviceRequest\(target,"DELETE","access",null,requireOwner\(\)\)/);assert.doesNotMatch(n,/e.status!=401&&e.status!=404|forgetLocal\(/);assert.match(n,/finishRevokedAssociation\(String expected,Promise promise\)/);assert.match(ui,/Vérifie les résultats dans Alfred avant de retirer le journal local/);});
