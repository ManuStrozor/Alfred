import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import vm from 'node:vm';
const source=readFileSync(new URL('./TransfertPrive.gs.txt',import.meta.url),'utf8');
const uuid='00000000-0000-0000-0000-000000000001',acct='a'.repeat(32),origin='https://alfred.exemple.workers.dev',marker='-----BEGIN PRIVATE KEY-----\nQUJD\n-----END PRIVATE KEY-----';
function fixture({owner=true,duplicate=false,wrongApp=false,redir=false,confirm='TRANSFERER',originInput=origin}={}){
 let written=false;const calls=[],reads=[],alerts=[],inputs=[acct,originInput,confirm,'jeton-factice'];
 const ui={Button:{OK:'ok'},ButtonSet:{OK_CANCEL:1},prompt(){const x=inputs.shift();return {getSelectedButton:()=> 'ok',getResponseText:()=>x};},alert(x){alerts.push(x)}};
 const bs=[{name:'PUBLIC_ORIGIN',type:'plain_text',text:origin},{name:'EB_APP_ID',type:'plain_text',text:wrongApp?'wrong':uuid},{name:'OWNER_TOKEN_HASH',type:'secret_text'},{name:'STATE_KEY',type:'secret_text'}];
 const env={SpreadsheetApp:{getUi:()=>ui},isAlfredOwner_:()=>owner,LockService:{getUserLock:()=>({waitLock(){},releaseLock(){}})},PropertiesService:{getUserProperties:()=>({getProperty(k){reads.push(k);return k==='EB_APP_ID'?uuid:marker}})},UrlFetchApp:{fetch(url,o){assert.ok(url.startsWith('https://api.cloudflare.com/client/v4/accounts/'+acct+'/workers/scripts/alfred/'));assert.equal(o.followRedirects,false);assert.equal(o.validateHttpsCertificates,true);
 calls.push(o.method);let result;
 if(url.endsWith('/settings'))result={bindings:bs};else if(o.method==='put'){assert.equal(JSON.parse(o.payload).text,marker);written=true;result={name:'EB_PRIVATE_KEY',type:'secret_text'}}else result=duplicate||written?[{name:'EB_PRIVATE_KEY',type:'secret_text'}]:[];
 return {getResponseCode:()=>redir?302:200,getContentText:()=>JSON.stringify({result,success:true})};
 }}};
 vm.runInNewContext(source+'\nalfredMigrerClePrivee_()',env);assert.ok(!alerts.join(' ').includes(marker));assert.ok(!alerts.join(' ').includes('jeton-factice'));return {calls,reads,written,alerts};
}
test('migration volontaire vers le Worker prévu uniquement',()=>{let x=fixture();assert.deepEqual(x.calls,['get','get','put','get']);assert.ok(x.written);assert.ok(x.alerts[0].includes('présent'));});
for(const [name,args] of Object.entries({existant:{duplicate:true},autreApplication:{wrongApp:true},décliné:{confirm:'NON'},redirection:{redir:true},mauvaiseOrigine:{originInput:'https://ailleurs.invalid'},autreUtilisateur:{owner:false}})){
 test('refus avant lecture de la clé : '+name,()=>{let x=fixture(args);assert.equal(x.written,false);assert.ok(!x.reads.includes('EB_PRIVATE_KEY'));});
}
