import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const source=readFileSync(new URL('./InitialisationPrivee.gs.txt',import.meta.url),'utf8');
const uuid='00000000-0000-0000-0000-000000000001',acct='a'.repeat(32),origin='https://alfred.manustrozor.workers.dev',marker='-----BEGIN PRIVATE KEY-----\nQUJD\n-----END PRIVATE KEY-----';
function fixture({owner=true,duplicate=false,wrongApp=false,redir=false,confirm='INITIALISER',originInput=origin,badPublic=false}={}){
 let written=false;const calls=[],reads=[];
 const bs=[{name:'PUBLIC_ORIGIN',type:'plain_text',text:origin},{name:'EB_APP_ID',type:'plain_text',text:wrongApp?'wrong':uuid},{name:'OWNER',type:'durable_object_namespace'}];
 const env={isAlfredOwner_:()=>owner,LockService:{getUserLock:()=>({waitLock(){},releaseLock(){}})},PropertiesService:{getUserProperties:()=>({getProperty(k){reads.push(k);return k==='EB_APP_ID'?uuid:marker}})},UrlFetchApp:{fetch(url,o){calls.push([url,o.method]);assert.equal(o.followRedirects,false);
 if(url===origin+'/')return {getResponseCode:()=>badPublic?200:404};
 if(url===origin+'/api/status')return {getResponseCode:()=>401};
 assert.ok(url.startsWith('https://api.cloudflare.com/client/v4/accounts/'+acct+'/workers/scripts/alfred/'));assert.equal(o.validateHttpsCertificates,true);
 let result;
 if(url.endsWith('/settings'))result={bindings:bs,observability:{enabled:false}};else if(o.method==='patch'){assert.ok(url.endsWith('/secrets-bulk'));const v=JSON.parse(o.payload).secrets;assert.equal(v.EB_PRIVATE_KEY.text,marker);assert.equal(v.STATE_KEY.text,'B'.repeat(43));assert.equal(v.OWNER_TOKEN_HASH.text,'C'.repeat(43));assert.equal(Object.keys(v).length,3);written=true;result={};}else result=duplicate?[{name:'STATE_KEY',type:'secret_text'}]:written?['OWNER_TOKEN_HASH','STATE_KEY','EB_PRIVATE_KEY'].map(name=>({name,type:'secret_text'})):[];
 return {getResponseCode:()=>redir?302:200,getContentText:()=>JSON.stringify({result,success:true})};
 }}};
 const res=vm.runInNewContext(source+'\nalfredInitialiserWorkerPrive(account,origin,token,confirm,hash,state)',{...env,account:acct,origin:originInput,token:'jeton-factice-essai',confirm,hash:'C'.repeat(43),state:'B'.repeat(43)});assert.ok(!JSON.stringify(res).includes(marker));assert.ok(!JSON.stringify(res).includes('jeton-factice'));return {calls,reads,written,res};
}
test('écriture unique propriétaire, secrets groupés',()=>{let x=fixture();assert.equal(x.res.ok,true);assert.ok(x.written);assert.equal(x.calls.filter(c=>c[1]==='patch').length,1);});
for(const [name,args] of Object.entries({existant:{duplicate:true},autreApplication:{wrongApp:true},décliné:{confirm:'NON'},redirection:{redir:true},mauvaiseOrigine:{originInput:'https://ailleurs.invalid'},autreUtilisateur:{owner:false},publicOuvert:{badPublic:true}})){
 test('refus avant lecture de la clé : '+name,()=>{let x=fixture(args);assert.equal(x.written,false);assert.ok(!x.reads.includes('EB_PRIVATE_KEY'));assert.equal(x.res.ok,false)});
}
test('Web Crypto produit deux aléas et SHA-256, aucune clé brute ne quitte le client',async()=>{
 let content;vm.runInNewContext(source+'\nalfredInitialiserOuvrir_()', {isAlfredOwner_:()=>true,SpreadsheetApp:{getUi:()=>({showModalDialog(h){content=h.html}})},HtmlService:{createHtmlOutput(html){return {html,setWidth(){return this},setHeight(){return this}}}}});
 let client=content.match(/<script>([\s\S]+)<\/script>/)[1];const ids={};const document={getElementById(id){return ids[id]??={value:'',checked:false,disabled:false,textContent:''}}};let sent;
 const chain={withSuccessHandler(){return this},withFailureHandler(){return this},alfredInitialiserWorkerPrive(...args){sent=args}};
 vm.runInNewContext(client,{document,window:{isSecureContext:true},crypto:webcrypto,Uint8Array,TextEncoder,btoa,google:{script:{run:chain}}});
 await ids.generate.onclick();const code=ids.code.textContent;assert.match(code,/^[A-Za-z0-9_-]{43}$/);
 document.getElementById('account').value=acct;document.getElementById('origin').value=origin;document.getElementById('token').value='fake-token';document.getElementById('confirm').value='INITIALISER';ids.saved.checked=true;ids.send.onclick();assert.equal(sent[4],Buffer.from(await webcrypto.subtle.digest('SHA-256',new TextEncoder().encode(code))).toString('base64url'));assert.equal(sent[5].length,43);assert.ok(!sent.includes(code));assert.equal(ids.token.value,'');
});
