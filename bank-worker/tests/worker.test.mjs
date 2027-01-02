import test from 'node:test';import assert from 'node:assert/strict';import {generateKeyPairSync,randomUUID,randomBytes,createHash,createHmac,verify} from 'node:crypto';
import worker,{BankOwner,bankAccountKind} from '../worker.mjs';
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048}),key=randomBytes(32).toString('base64url'),hash=v=>createHash('sha256').update(v).digest('base64url');
function fixture(origin='https://alfred.exemple.workers.dev'){const kv=new Map(),storage={get:async k=>kv.get(k),put:async(k,v)=>kv.set(k,v),delete:async k=>kv.delete(k),setAlarm:async()=>{}},kid=randomUUID(),env={PUBLIC_ORIGIN:origin,EB_APP_ID:kid,EB_PRIVATE_KEY:privateKey.export({format:'pem',type:'pkcs8'}),OWNER_TOKEN_HASH:hash(key),STATE_KEY:randomBytes(32).toString('base64url')};const obj=new BankOwner({storage},env);env.OWNER={idFromName:()=>1,get:()=>obj};const calls=[],bank='Banque fictive FR',sid=randomUUID(),uid=randomUUID(),day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date());let sandbox=false,fail=false,extraHistory=false,loop=false;
 const ctx=obj.context.bind(obj);obj.context=()=>({...ctx(),transport:async(url,opt)=>{const u=new URL(url);assert.equal(u.origin,'https://api.enablebanking.com');const [h,p,sig]=opt.headers.Authorization.slice(7).split('.');assert.ok(verify('RSA-SHA256',Buffer.from(h+'.'+p),publicKey,Buffer.from(sig,'base64url')));const claim=JSON.parse(Buffer.from(p,'base64url'));assert.equal(claim.exp-claim.iat,120);assert.equal(opt.redirect,'error');const b=opt.body&&JSON.parse(opt.body),path=u.pathname;calls.push([path,opt.method,b,u.search]);let out;if(path==='/application')out={active:true,kid,environment:sandbox?'SANDBOX':'PRODUCTION',services:['AIS'],redirect_urls:[origin+'/callback',env.PUBLIC_ORIGIN+'/callback']};else if(path==='/aspsps')out={aspsps:[{name:bank,country:'FR',maximum_consent_validity:86400}]};else if(path==='/auth')out={url:'https://auth.enablebanking.com/ais/start?test=1'};else if(path==='/sessions')out={session_id:sid,aspsp:{name:bank,country:'FR'},accounts:[{uid,identification_hash:'synthetic',currency:'EUR',name:'Compte test',cash_account_type:'SVGS',product:'PRIVATE_PRODUCT'}],access:{valid_until:new Date(Date.now()+86400000).toISOString()}};else if(path.endsWith('/balances'))out={balances:[{balance_type:'CLBD',reference_date:day,balance_amount:{amount:'162.00',currency:'EUR'}}]};else if(path.endsWith('/transactions')){if(!u.searchParams.get('continuation_key'))out={transactions:[{entry_reference:'01',status:'BOOK',booking_date:u.searchParams.get('date_to')||day,transaction_amount:{amount:'18.00',currency:'EUR'},credit_debit_indicator:'DBIT',remittance_information:['Courses'],bank_transaction_code:{code:'CARD_PAYMENT',sub_code:'POSD',description:'Card'},creditor_account:{iban:'PRIVATE_SYNTHETIC_IBAN'},provider:{type:'card',token:'PRIVATE_SYNTHETIC_TOKEN'}}],continuation_key:'page2'};else if(fail)return new Response('private not to log',{status:typeof fail==='number'?fail:503});else if(loop)out={transactions:[],continuation_key:'page2'};else out={transactions:extraHistory?[{entry_reference:'02',status:'BOOK',booking_date:u.searchParams.get('date_from'),transaction_amount:{amount:'2.00',currency:'EUR'},credit_debit_indicator:'CRDT',remittance_information:['Historique synthétique']}]:[]};}else if(path==='/sessions/'+sid&&opt.method==='delete')return new Response(null,{status:204});else throw Error('unexpected');return Response.json(out);}});
 const call=(a,arg={},tok=key)=>worker.fetch(new Request(origin+'/api/'+a,{method:'POST',headers:{Authorization:'Bearer '+tok,'Content-Type':'application/json'},body:JSON.stringify(arg)}),env),ret=(state,code='synthetic-code')=>worker.fetch(new Request(origin+'/callback?'+new URLSearchParams({state,code})),env);return{kv,env,obj,call,ret,calls,bank,sid,uid,origin,sandbox:x=>sandbox=x,fail:x=>fail=x,extraHistory:x=>extraHistory=x,loop:x=>loop=x};}
test('owner only, no Google, no old consent, no payments, no sandbox',async()=>{const f=fixture();assert.equal((await f.call('banks',{},'wrong')).status,401);assert.equal((await f.call('pay')).status,404);assert.equal(f.calls.length,0);assert.equal((await (await f.call('status')).json()).status,'none');f.sandbox(true);assert.deepEqual(await(await f.call('begin',{bank:f.bank})).json(),{error:'NOT_PRODUCTION'});assert.equal(f.calls.some(x=>x[0]==='/auth'),false);});
test('bank redirect → one-use anonymous callback only → paired finish → EUR import + pagination failure + revoke',async()=>{const f=fixture();assert.equal((await f.call('begin',{bank:f.bank})).status,200);const auth=f.calls.find(x=>x[0]==='/auth')[2],state=auth.state;assert.equal(auth.redirect_url,f.origin+'/callback');assert.equal(auth.access.balances,true);assert.match(state,/^[-\w]{43}$/);assert.equal((await f.ret('A'.repeat(43))).status,400);assert.equal((await f.ret(state)).status,200);assert.equal((await f.ret(state)).status,400);assert.equal((await f.call('finish',{},'wrong')).status,401);assert.equal(f.calls.some(x=>x[0]==='/sessions'),false);assert.ok(!JSON.stringify([...f.kv]).includes('synthetic-code'));const active=await(await f.call('finish')).json();assert.equal(active.status,'active');assert.equal(active.accounts[0].accountKind,'savings');assert.ok(!JSON.stringify(active).includes('PRIVATE_PRODUCT'));const key=active.accounts[0].key;assert.ok(!JSON.stringify(active).includes(f.sid)&&!JSON.stringify(active).includes(f.uid));assert.ok(!JSON.stringify([...f.kv]).includes(f.sid));const st=await(await f.call('sync',{key})).json();assert.equal(st.balance,16200);assert.equal(st.accountKind,'savings');assert.ok(!JSON.stringify(st).includes('PRIVATE_PRODUCT'));assert.equal(st.entries[0].cents,-1800);f.fail(true);assert.deepEqual(await(await f.call('sync',{key})).json(),{error:'PROVIDER_503'});await f.call('finish');assert.equal(f.calls.filter(x=>x[0]==='/sessions').length,1);assert.equal((await(await f.call('revoke')).json()).status,'none');assert.equal(f.kv.size,0);});
test('wrong host, arbitrary browser origin, invalid config, no capability leakage',async()=>{const f=fixture();assert.equal((await worker.fetch(new Request('https://other.invalid/callback?state='+'A'.repeat(43)),f.env)).status,404);const r=new Request(f.origin+'/api/status',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json',Origin:'https://other.invalid'},body:'{}'});assert.equal((await worker.fetch(r,f.env)).status,404);delete f.env.OWNER_TOKEN_HASH;assert.equal((await f.call('banks')).status,401);assert.equal(f.calls.length,0);});

test('owner opt-in metadata via actual /api/sync; old clients remain unchanged and no private fields leak',async()=>{
 const f=fixture();assert.equal((await f.call('begin',{bank:f.bank})).status,200);
 await f.ret(f.calls.find(x=>x[0]==='/auth')[2].state);
 const active=await(await f.call('finish')).json();const key=active.accounts[0].key;
 const old=await(await f.call('sync',{key})).json();assert.equal(old.metadataVersion,undefined);assert.equal(old.entries[0].metadata,undefined);
 const rich=await(await f.call('sync',{key,metadata:true})).json();
 assert.equal(rich.metadataVersion,1);assert.equal(rich.entries[0].metadata['bank_transaction_code.code'],'CARD_PAYMENT');assert.equal(rich.entries[0].metadata['presence.creditor_account'],true);
 assert.equal(rich.entries[0].metadata['provider.type'],'card');assert.ok(!JSON.stringify(rich).includes('PRIVATE_SYNTHETIC'));
 assert.equal(rich.entries[0].id,old.entries[0].id);assert.equal(rich.balance,old.balance);
});

test('custom historical request exact inclusive dates across 2+ years, no balance call, two pages, owner only',async()=>{
 const f=fixture();assert.equal((await f.call('begin',{bank:f.bank})).status,200);
 await f.ret(f.calls.find(x=>x[0]==='/auth')[2].state);
 const active=await(await f.call('finish')).json();const key=active.accounts[0].key;
 const from='2022-01-01',to='2024-12-31';f.extraHistory(true);
 const before=f.calls.length;assert.equal((await f.call('history',{key,from,to},'wrong')).status,401);assert.equal(f.calls.length,before);
 const result=await(await f.call('history',{key,from,to})).json();
 assert.equal(result.historyOnly,true);assert.equal(result.from,from);assert.equal(result.to,to);assert.equal(result.metadataVersion,1);
 assert.equal(result.balance,undefined);assert.equal(result.asOf,undefined);assert.deepEqual(result.entries.map(t=>t.date),[to,from]);
 const requests=f.calls.slice(before);assert.equal(requests.length,2);
 for(const req of requests){assert.match(req[0],/transactions$/);const q=new URLSearchParams(req[3]);assert.equal(q.get('date_from'),from);assert.equal(q.get('date_to'),to);assert.equal(q.get('transaction_status'),'BOOK');}
 assert.equal(requests.some(r=>r[0].endsWith('/balances')),false);
 // Invalid dates, no side effects; historical pagination errors return no entries.
 for(const bad of [{from:'2024-02-30',to},{from:to,to:from},{from,to:'9999-12-31'}]){
  const n=f.calls.length;assert.deepEqual(await(await f.call('history',{key,...bad})).json(),{error:'RANGE'});assert.equal(f.calls.length,n);
 }
 f.fail(429);assert.deepEqual(await(await f.call('history',{key,from,to})).json(),{error:'PROVIDER_429'});
 f.fail(false);f.loop(true);assert.deepEqual(await(await f.call('history',{key,from,to})).json(),{error:'PAGE'});
 f.loop(false);await f.call('revoke');assert.deepEqual(await(await f.call('history',{key,from,to})).json(),{error:'NO_SESSION'});
});

test('account kind is an allowlist, never forwards arbitrary bank data',()=>{assert.equal(bankAccountKind('SVGS'),'savings');assert.equal(bankAccountKind('CACC'),'checking');assert.equal(bankAccountKind(undefined),'unknown');assert.equal(bankAccountKind('PERSONAL_SECRET'),'unknown');});

test('two independent authorizations, stable identities, legacy isolation, encrypted state and targeted renewal',async()=>{
 const f=fixture(),base=f.obj.context.bind(f.obj),bank2='Deuxième banque fictive',sid2=randomUUID(),uid2=randomUUID();
 let bank=f.bank,empty=false,expired=false,fail=false;
 f.obj.context=()=>{const c=base(),old=c.transport;c.transport=async(url,opt)=>{
 const u=new URL(url),p=u.pathname;
 if(p==='/aspsps'){const j=await(await old(url,opt)).json();j.aspsps.push({name:bank2,country:'FR',maximum_consent_validity:86400,logo:'https://enablebanking.com/brands/FR/Deuxieme%20banque/'});return Response.json(j);}
 if(p==='/auth'){bank=JSON.parse(opt.body).aspsp.name;return old(url,opt);}
 if(p==='/sessions'&&bank===bank2){f.calls.push([p,opt.method]);return Response.json({session_id:sid2,aspsp:{name:bank2,country:'FR'},accounts:empty?[]:[{uid:uid2,identification_hash:'synthetic',currency:'EUR',name:'Compte test'}],access:{valid_until:new Date(Date.now()+(expired?-1:86400000)).toISOString()}});}
 if(p==='/sessions/'+sid2&&opt.method==='delete'){f.calls.push([p,opt.method]);return new Response(null,{status:204});}
 if(p.includes(uid2)&&fail)return new Response('private',{status:429});
 return old(url,opt);
 };return c};
 const modern=(a,arg={})=>f.call(a,{protocol:2,...arg}),json=async p=>await(await p).json();
 async function authorize(b,legacy=false){const call=legacy?f.call:modern;assert.equal((await call('begin',{bank:b})).status,200);const state=f.calls.filter(x=>x[0]==='/auth').at(-1)[2].state;assert.equal((await f.ret(state)).status,200);return json(call('finish'));}
 const old=await authorize(f.bank,true),k1=old.accounts[0].key;
 assert.equal((await json(modern('status'))).connections[0].accounts[0].key,k1);
 assert.equal((await modern('begin',{bank:bank2})).status,200);
 const state=f.calls.filter(x=>x[0]==='/auth').at(-1)[2].state;
 assert.deepEqual(await json(modern('begin',{bank:bank2})),{error:'PENDING'});
 assert.equal((await f.ret('X'.repeat(43))).status,400);
 assert.equal((await f.ret(state)).status,200);
 assert.equal((await json(f.call('finish'))).institution,f.bank);
 const both=await json(modern('finish'));assert.equal(both.connections.length,2);
 const second=both.connections.find(b=>b.institution===bank2),k2=second.accounts[0].key;
 assert.notEqual(k1,k2);assert.ok(second.logo.startsWith('https://enablebanking.com/brands/FR/'));
 assert.ok(!JSON.stringify([...f.kv]).includes(sid2));assert.ok(!JSON.stringify(both).includes(uid2));
 assert.deepEqual(await json(f.call('sync',{key:k2})),{error:'NO_SESSION'});
 assert.deepEqual(await json(modern('sync',{institution:f.bank,key:k2})),{error:'NO_SESSION'});
 const a=await json(modern('sync',{institution:f.bank,key:k1})),b=await json(modern('sync',{institution:bank2,key:k2}));
 assert.equal(a.balance,b.balance);assert.notEqual(a.entries[0].id,b.entries[0].id);
 fail=true;assert.deepEqual(await json(modern('sync',{institution:bank2,key:k2})),{error:'PROVIDER_429'});
 assert.equal((await json(modern('sync',{institution:f.bank,key:k1}))).balance,a.balance);fail=false;
 assert.equal((await json(modern('history',{institution:bank2,key:k2,from:'2024-01-01',to:'2024-01-02'}))).historyOnly,true);
 const rem=await json(modern('revoke',{institution:bank2}));assert.equal(rem.connections.length,1);assert.equal(rem.connections[0].accounts[0].key,k1);
 assert.equal(f.calls.filter(x=>x[0]==='/sessions/'+f.sid).length,0);
 const renewed=await authorize(bank2);assert.equal(renewed.connections.find(x=>x.institution===bank2).accounts[0].key,k2);
 assert.equal((await json(f.call('revoke'))).status,'none');
 assert.equal((await json(modern('status'))).connections[0].institution,bank2);
 assert.deepEqual(await json(f.call('begin',{bank:f.bank})),{error:'REVOKE_FIRST'});
 await modern('revoke',{institution:bank2});
 empty=true;assert.deepEqual(await authorize(bank2),{error:'ACCOUNT_NOT_LINKED'});
 const missing=await json(modern('status'));assert.equal(missing.connections[0].status,'expired');assert.equal(missing.connections[0].accounts.length,0);
 await modern('revoke',{institution:bank2});empty=false;expired=true;
 assert.deepEqual(await authorize(bank2),{error:'SESSION'});assert.equal((await json(modern('status'))).connections[0].status,'expired');
});

test('logo allowlist only official public brand paths',async()=>{
 const {bankLogo}=await import('../worker.mjs');
 assert.equal(bankLogo('https://enablebanking.com/brands/FR/Revolut/'),'https://enablebanking.com/brands/FR/Revolut/');
 for(const c of ['BE','FI','DE','NL','GB','FR']){const raw=`https://enablebanking.com/brands/${c}/Marque%20Fictive/`;assert.equal(bankLogo(raw),raw);}
 assert.equal(bankLogo('https://enablebanking.com/brands/BE/iBanFirst/'),'https://enablebanking.com/brands/BE/iBanFirst/');
 for(const url of ['https://enablebanking.com/brands/BEL/Marque/','https://enablebanking.com/brands/be/Marque/','https://enablebanking.com/brands/BE/Marque/-/preview/256x256/','https://evil.invalid/brands/FR/Revolut/','https://enablebanking.com/cp/applications','https://enablebanking.com/brands/FR/Revolut/?token=secret','https://name:pw@enablebanking.com/brands/FR/Revolut/','https://enablebanking.com/brands/FR/a%2fb/','http://enablebanking.com/brands/FR/Revolut/'])assert.equal(bankLogo(url),null);
});
test('OTHR read capability: complete read, explicit provenance; old clients refuse; existing history fallback only with opt in, never partial',async()=>{
 const f=fixture(),base=f.obj.context.bind(f.obj);let balances=[{balance_type:'OTHR',balance_amount:{amount:'321.00',currency:'EUR'}}];
 f.obj.context=()=>{const c=base(),old=c.transport;c.transport=async(url,opt)=>new URL(url).pathname.endsWith('/balances')?Response.json({balances}):old(url,opt);return c};
 assert.equal((await f.call('begin',{bank:f.bank})).status,200);await f.ret(f.calls.find(x=>x[0]==='/auth')[2].state);const active=await(await f.call('finish')).json(),key=active.accounts[0].key;
 const args={key,balanceMode:'available',instantBalance:true,metadata:true};
 assert.deepEqual(await(await f.call('sync',args)).json(),{error:'BALANCE',balanceTypes:['OTHR']});
 const full=await(await f.call('sync',{...args,otherBalance:true})).json();assert.equal(full.balanceKind,'other');assert.equal(full.balanceType,'OTHR');assert.equal(full.balance,32100);assert.equal(full.referenceDateKnown,false);assert.equal(full.entries.length,1);
 balances=[...balances,{balance_type:'OTHR',balance_amount:{amount:'123.00',currency:'EUR'}}];
 const refused=await(await f.call('sync',{...args,otherBalance:true})).json();assert.deepEqual(refused,{error:'BALANCE',balanceTypes:['OTHR']});
 const history=await(await f.call('sync',{...args,otherBalance:true,historyIfBalanceUnavailable:true})).json();assert.equal(history.historyOnly,true);assert.equal(history.balance,undefined);assert.equal(history.asOf,undefined);assert.equal(history.entries.length,1);assert.deepEqual(history.balanceUnavailable,['OTHR']);
 f.fail(429);const error=await(await f.call('sync',{...args,otherBalance:true,historyIfBalanceUnavailable:true})).json();assert.deepEqual(error,{error:'PROVIDER_429'});
});

test('verified return public association uses only fixed signed app, no data / APIs / redirects',async()=>{
 const f=fixture('https://alfred.manustrozor.workers.dev');
 const link=await worker.fetch(new Request(f.origin+'/.well-known/assetlinks.json'),f.env);
 assert.equal(link.status,200);assert.equal(link.headers.get('Content-Type'),'application/json');
 assert.deepEqual(await link.json(),[{relation:['delegate_permission/common.handle_all_urls'],target:{namespace:'android_app',package_name:'fr.manu.alfred.banque',sha256_cert_fingerprints:['3B:32:A7:DB:EF:E2:3A:9B:64:3C:F9:F5:F5:7D:DA:8C:D1:D1:84:1B:5E:9A:EB:16:64:FD:1B:96:B6:01:75:F2']}}]);
 const page=await worker.fetch(new Request(f.origin+'/app/return'),f.env);
 assert.equal(page.status,200);assert.match(await page.text(),/intent:\/\/bank-return#Intent;scheme=alfred-prive;package=fr\.manu\.alfred\.banque;end/);assert.equal(page.headers.get('Referrer-Policy'),'no-referrer');
 assert.equal((await worker.fetch(new Request(f.origin+'/app/return?code=private'),f.env)).status,404);
 assert.equal(f.calls.length,0);assert.equal(f.kv.size,0);
});
test('opt-in authorized callback redirects to clean fixed app link; wrong, replay, duplicates, cancellation and scoped finish',async()=>{
 const f=fixture('https://alfred.manustrozor.workers.dev'),modern=(a,arg={},tok=key)=>f.call(a,{protocol:2,...arg},tok);
 const start=await(await modern('begin',{bank:f.bank,appReturn:true})).json(),state=f.calls.find(x=>x[0]==='/auth')[2].state;
 assert.match(start.returnId,/^[-\w]{43}$/);assert.notEqual(start.returnId,state);
 const p=(await(await modern('status')).json()).pending;assert.equal(p.returnId,start.returnId);assert.equal(p.ready,false);
 assert.equal((await f.ret('A'.repeat(43))).status,400);
 assert.equal((await worker.fetch(new Request(f.origin+'/callback?state='+state+'&state='+state+'&code=synthetic'),f.env)).status,400);
 const response=await f.ret(state);assert.equal(response.status,303);assert.equal(response.headers.get('Location'),f.origin+'/app/return');assert.equal(await response.text(),'');assert.equal(response.headers.get('Referrer-Policy'),'no-referrer');
 assert.equal((await f.ret(state)).status,400);
 assert.equal((await modern('finish',{institution:f.bank,returnId:start.returnId},'wrong')).status,401);
 assert.equal((await modern('finish',{institution:'Another',returnId:start.returnId})).status,422);
 assert.equal((await modern('finish',{institution:f.bank,returnId:'X'.repeat(43)})).status,422);
 assert.equal(f.calls.filter(x=>x[0]==='/sessions').length,0);
 const result=await(await modern('finish',{institution:f.bank,returnId:start.returnId})).json();assert.equal(result.connections[0].status,'active');assert.equal(result.pending,null);
 assert.equal((await modern('finish',{institution:f.bank,returnId:start.returnId})).status,422);assert.equal(f.calls.filter(x=>x[0]==='/sessions').length,1);
 await modern('revoke',{institution:f.bank});
 const again=await(await modern('begin',{bank:f.bank,appReturn:true})).json(),s2=f.calls.filter(x=>x[0]==='/auth').at(-1)[2].state;
 const denied=await worker.fetch(new Request(f.origin+'/callback?state='+s2+'&error=access_denied'),f.env);assert.equal(denied.status,303);assert.equal(denied.headers.get('Location'),f.origin+'/app/return');assert.equal((await(await modern('status')).json()).pending,null);assert.equal((await modern('finish',{institution:f.bank,returnId:again.returnId})).status,422);
 const legacy=await(await modern('begin',{bank:f.bank})).json();assert.equal(legacy.returnId,undefined);const s3=f.calls.filter(x=>x[0]==='/auth').at(-1)[2].state;const old=await f.ret(s3);assert.equal(old.status,200);assert.match(await old.text(),/Reviens dans Alfred/);assert.equal(old.headers.get('Location'),null);assert.equal((await(await modern('finish')).json()).connections.length,1);
});
test('expired modern callback cannot open the app or exchange a code',async t=>{
 const f=fixture('https://alfred.manustrozor.workers.dev');
 const r=await(await f.call('begin',{bank:f.bank,protocol:2,appReturn:true})).json(),state=f.calls.find(x=>x[0]==='/auth')[2].state;
 const now=Date.now();t.mock.method(Date,'now',()=>now+601000);
 const ret=await f.ret(state);assert.equal(ret.status,400);assert.equal(ret.headers.get('Location'),null);
 assert.equal((await(await f.call('status',{protocol:2})).json()).pending,null);
 assert.equal((await f.call('finish',{protocol:2,institution:f.bank,returnId:r.returnId})).status,422);assert.equal(f.calls.filter(x=>x[0]==='/sessions').length,0);
});
test('reference gaps never invent transaction IDs; complete current snapshot isolated from ambiguous history, old clients remain strict',async()=>{
 const f=fixture(),base=f.obj.context.bind(f.obj),today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date());let amount='0.00',entries=[];
 const row=(ref,transaction_id)=>({entry_reference:ref,transaction_id,status:'BOOK',booking_date:today,transaction_amount:{amount:'12.00',currency:'EUR'},credit_debit_indicator:'DBIT',remittance_information:['Identique']});
 f.obj.context=()=>{const c=base(),old=c.transport;c.transport=async(url,opt)=>{const u=new URL(url);if(u.pathname.endsWith('/balances'))return Response.json({balances:[{balance_type:'OTHR',balance_amount:{amount,currency:'EUR'}}]});if(u.pathname.endsWith('/transactions'))return Response.json({transactions:entries});return old(url,opt);};return c;};
 await f.call('begin',{bank:f.bank});await f.ret(f.calls.find(x=>x[0]==='/auth')[2].state);const k=(await(await f.call('finish')).json()).accounts[0].key;
 const args={key:k,balanceMode:'available',instantBalance:true,otherBalance:true,metadata:true,from:today};
 entries=[row(undefined,'unstable-1'),row(undefined,'unstable-2'),row('known','other')];
 assert.deepEqual(await(await f.call('sync',args)).json(),{error:'REFERENCE'});
 const zero=await(await f.call('sync',{...args,referenceGap:true})).json();assert.equal(zero.balance,0);assert.deepEqual(zero.referenceGap,{missing:2,ambiguous:0,withheld:3});assert.deepEqual(zero.entries,[]);
 amount='300.00';entries=[row('duplicate','x'),row('duplicate','y'),row('known','z')];const result=await(await f.call('sync',{...args,referenceGap:true})).json();assert.equal(result.balance,30000);assert.deepEqual(result.referenceGap,{missing:0,ambiguous:2,withheld:3});assert.deepEqual(result.entries,[]);
 entries=[row('first','x'),row('second','y'),row('known','z')];const full=await(await f.call('sync',{...args,referenceGap:true})).json();assert.equal(full.referenceGap,undefined);assert.equal(new Set(full.entries.map(t=>t.id)).size,3);
 entries=entries.map((t,i)=>({...t,transaction_id:'changed-'+i}));const again=await(await f.call('sync',{...args,referenceGap:true})).json();assert.deepEqual(again.entries,full.entries);
});

test('reconciliation capability returns all BOOK occurrences, only unique hashed references, HMAC evidence and no raw IBAN',async()=>{
 const f=fixture(),base=f.obj.context.bind(f.obj),today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date());
 const row=(reference,transaction_id)=>({entry_reference:reference,transaction_id,status:'BOOK',booking_date:today,transaction_amount:{amount:'12.00',currency:'EUR'},credit_debit_indicator:'DBIT',remittance_information:['Virement FR7612345678901234567890123'],reference_number:'PRIVATE_REFERENCE',creditor_account:{iban:'PRIVATE_IBAN'}});
 let rows=[row(undefined,'unstable-1'),row(undefined,'unstable-2'),row('duplicate','x'),row('duplicate','y'),row('unique','z')],badPage=false;
 f.obj.context=()=>{const c=base(),old=c.transport;c.transport=async(url,opt)=>{const u=new URL(url);if(u.pathname.endsWith('/transactions')){if(!u.searchParams.get('continuation_key'))return Response.json({transactions:rows.slice(0,3),continuation_key:'next'});if(badPage)return new Response('unavailable',{status:503});return Response.json({transactions:rows.slice(3)});}return old(url,opt);};return c;};
 await f.call('begin',{bank:f.bank,protocol:2});await f.ret(f.calls.find(x=>x[0]==='/auth')[2].state);const k=(await(await f.call('finish',{protocol:2})).json()).connections[0].accounts[0].key;
 const args={protocol:2,institution:f.bank,key:k,balanceMode:'available',metadata:true,from:today,referenceGap:true};
 const old=await(await f.call('sync',args)).json();assert.equal(old.referenceGap.withheld,5);assert.equal(old.observations,undefined);
 const result=await(await f.call('sync',{...args,reconcileVersion:1})).json();assert.equal(result.reconcileVersion,1);assert.deepEqual(result.entries,[]);assert.equal(result.observations.length,5);assert.equal(result.observations.filter(o=>o.reference).length,1);assert.equal(result.observations.filter(o=>o.duplicate).length,2);assert.equal(new Set(result.observations.map(o=>o.fingerprint)).size,1);assert.doesNotMatch(JSON.stringify(result),/FR76|PRIVATE_REFERENCE|PRIVATE_IBAN|unstable-1/);
 rows=rows.map((t,i)=>({...t,transaction_id:'another-'+i}));const again=await(await f.call('sync',{...args,reconcileVersion:1})).json();assert.deepEqual(again.observations,result.observations);
 badPage=true;assert.deepEqual(await(await f.call('sync',{...args,reconcileVersion:1})).json(),{error:'PROVIDER_503'});
});
test('regression 0.9.6: OTHR 300 EUR + BOOK without reference or booking_date',async()=>{
 const f=fixture(),base=f.obj.context.bind(f.obj),today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date());
 f.obj.context=()=>{const c=base(),old=c.transport;c.transport=async(url,opt)=>{const u=new URL(url);if(u.pathname.endsWith('/balances'))return Response.json({balances:[{balance_type:'OTHR',balance_amount:{amount:'300.00',currency:'EUR'}}]});if(u.pathname.endsWith('/transactions'))return Response.json({transactions:[{status:'BOOK',transaction_amount:{amount:'25.00',currency:'EUR'},credit_debit_indicator:'DBIT',transaction_date:today,remittance_information:['Virement synthétique']}]});return old(url,opt);};return c;};
 await f.call('begin',{bank:f.bank,protocol:2});await f.ret(f.calls.find(x=>x[0]==='/auth')[2].state);const k=(await(await f.call('finish',{protocol:2})).json()).connections[0].accounts[0].key;
 const args={protocol:2,institution:f.bank,key:k,balanceMode:'available',metadata:true,instantBalance:true,otherBalance:true,referenceGap:true,from:today};
 const v095=await(await f.call('sync',args)).json();assert.equal(v095.balance,30000);assert.equal(v095.referenceGap.withheld,1);
 const v096=await(await f.call('sync',{...args,reconcileVersion:1})).json();assert.deepEqual(v096,{error:'UNAVAILABLE'});
 const v097=await(await f.call('sync',{...args,reconcileVersion:2})).json();assert.equal(v097.balance,30000);assert.equal(v097.reconcileVersion,2);assert.equal(v097.observations.length,1);assert.equal(v097.observations[0].dateSource,'transaction');assert.equal(v097.observations[0].reference,null);assert.equal(v097.observationGap,undefined);
});
test('v2 quarantines only nonexploitable BOOK rows, retains genuine balance, typed reasons, and marks duplicate refs spanning invalid rows',async()=>{
 const f=fixture(),base=f.obj.context.bind(f.obj),today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date());let failPage=false;
 const good={status:'BOOK',entry_reference:'unique',booking_date:today,transaction_amount:{amount:'12.00',currency:'EUR'},credit_debit_indicator:'DBIT',remittance_information:['Synthétique']};
 const rows=[good,{...good,entry_reference:'dup'},{...good,entry_reference:'dup',booking_date:undefined},{...good,entry_reference:null,booking_date:undefined,value_date:today},{...good,entry_reference:null,booking_date:'0000-00-00'},{...good,entry_reference:null,transaction_amount:{amount:'0.001',currency:'EUR'}},{...good,entry_reference:null,transaction_amount:{amount:'12.00',currency:'USD'}},{...good,entry_reference:null,credit_debit_indicator:'UNKNOWN'},null];
 f.obj.context=()=>{const c=base(),old=c.transport;c.transport=async(url,opt)=>{const u=new URL(url);if(u.pathname.endsWith('/balances'))return Response.json({balances:[{balance_type:'OTHR',balance_amount:{amount:'300.00',currency:'EUR'}}]});if(u.pathname.endsWith('/transactions'))return failPage?new Response('private response body',{status:503}):Response.json({transactions:rows});return old(url,opt);};return c;};
 await f.call('begin',{bank:f.bank,protocol:2});await f.ret(f.calls.find(x=>x[0]==='/auth')[2].state);const k=(await(await f.call('finish',{protocol:2})).json()).connections[0].accounts[0].key;
 const args={protocol:2,institution:f.bank,key:k,balanceMode:'available',metadata:true,instantBalance:true,otherBalance:true,referenceGap:true,reconcileVersion:2,from:today};
 const result=await(await f.call('sync',args)).json();assert.equal(result.balance,30000);assert.equal(result.observations.length,3);assert.equal(result.observations[1].duplicate,true);assert.equal(result.observations[1].reference,null);assert.equal(result.observations[2].dateSource,'value');assert.deepEqual(result.observationGap,{withheld:6,missingDate:1,invalidDate:1,invalidAmount:2,invalidDirection:1,invalidStatus:1});
 failPage=true;assert.deepEqual(await(await f.call('sync',args)).json(),{error:'PROVIDER_503',phase:'transactions'});
});
test('v3 exact EUR cents and direction: no rounding, conversion or duplicate, v2 unchanged',async()=>{
 const f=fixture(),base=f.obj.context.bind(f.obj),today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date());
 const row=(ref,amount,direction='DBIT',currency='EUR')=>({status:'BOOK',entry_reference:ref,booking_date:today,transaction_amount:{amount,currency},credit_debit_indicator:direction,remittance_information:['FICTIF']});
 let rows=[row('A','-25.0000'),row('B','25.0000','CRDT'),row('C','0.0000'),row('D','+1.20','CRDT'),row('E','1.2000'),row('F','-1.20','CRDT'),row('G','+1.20','DBIT'),row('H','1.2001'),row('I',12.23),row('J','1,50'),row('K','2','CRDT','USD'),{...row('L','2'),transaction_amount:{amount:'2'}},row('M','0.000'),row('M','-0.00')];
 f.obj.context=()=>{const c=base(),old=c.transport;c.transport=async(url,opt)=>{const u=new URL(url);if(u.pathname.endsWith('/balances'))return Response.json({balances:[{balance_type:'OTHR',balance_amount:{amount:'300.00',currency:'EUR'}}]});if(u.pathname.endsWith('/transactions'))return Response.json({transactions:rows});return old(url,opt);};return c;};
 await f.call('begin',{bank:f.bank,protocol:2});await f.ret(f.calls.find(x=>x[0]==='/auth')[2].state);const k=(await(await f.call('finish',{protocol:2})).json()).connections[0].accounts[0].key;
 const args={protocol:2,institution:f.bank,key:k,balanceMode:'available',metadata:true,instantBalance:true,otherBalance:true,referenceGap:true,from:today};
 const v2=await(await f.call('sync',{...args,reconcileVersion:2})).json();assert.equal(v2.balance,30000);assert.equal(v2.observationGap.amountReasons,undefined);
 const v3=await(await f.call('sync',{...args,reconcileVersion:3})).json();assert.equal(v3.balance,30000);assert.equal(v3.reconcileVersion,3);assert.deepEqual(v3.observations.map(o=>o.cents),[-2500,2500,0,120,-120,0,0]);assert.equal(v3.observations.filter(o=>o.duplicate).length,2);
 assert.deepEqual(v3.observationGap,{withheld:7,missingDate:0,invalidDate:0,invalidAmount:7,invalidDirection:0,invalidStatus:0,amountReasons:{currencyMissing:1,currencyUnsupported:1,amountType:1,amountFormat:1,amountPrecision:1,amountSign:2}});
 assert.doesNotMatch(JSON.stringify(v3.observationGap),/USD|1.2001|12.23|FICTIF/);
 const reread=await(await f.call('sync',{...args,reconcileVersion:3})).json();assert.deepEqual(reread.observations,v3.observations);
 const old=v3.observations[0];rows=[row('A','25.00')];const norm=await(await f.call('sync',{...args,reconcileVersion:3})).json();assert.equal(norm.observations[0].fingerprint,old.fingerprint);assert.equal(norm.observations[0].reference,old.reference);
});
for(const [terminalStatus,terminalCode] of [[401,'EXPIRED_SESSION'],[400,'CLOSED_SESSION'],[400,'EXPIRED_SESSION']])test('renewal: DELETE '+terminalStatus+' '+terminalCode+' is terminal; other banks and stable identity survive',async t=>{
 const f=fixture(),base=f.obj.context.bind(f.obj),bank2='Autre banque fictive',sid2=randomUUID(),uid2=randomUUID(),renewedSid=randomUUID(),renewedUid=randomUUID();
 let bank=f.bank,first=true,deleteResponse=()=>Response.json({error:'EXPIRED_SESSION',message:'private'}, {status:401}),sessionPosts=0;
 f.obj.context=()=>{const c=base(),old=c.transport;c.transport=async(url,opt)=>{
 const p=new URL(url).pathname;
 if(p==='/aspsps'){const j=await(await old(url,opt)).json();j.aspsps.push({name:bank2,country:'FR',maximum_consent_validity:180*86400});return Response.json(j);}
 if(p==='/auth'){bank=JSON.parse(opt.body).aspsp.name;return old(url,opt);}
 if(p==='/sessions'){sessionPosts++;if(bank===bank2)return Response.json({session_id:sid2,aspsp:{name:bank2,country:'FR'},accounts:[{uid:uid2,identification_hash:'other-synthetic',currency:'EUR'}],access:{valid_until:new Date(Date.now()+180*86400000).toISOString()}});if(first){first=false;return old(url,opt);}return Response.json({session_id:renewedSid,aspsp:{name:f.bank,country:'FR'},accounts:[{uid:renewedUid,identification_hash:'synthetic',currency:'EUR'}],access:{valid_until:new Date(Date.now()+86400000).toISOString()}});}
 if(p==='/sessions/'+f.sid&&opt.method==='delete')return deleteResponse();
 if(p==='/sessions/'+sid2&&opt.method==='delete')throw Error('wrong bank');
 return old(url,opt);
 };return c};
 const call=(action,args={})=>f.call(action,{protocol:2,...args}),json=async p=>(await p).json();
 const authorize=async b=>{assert.equal((await call('begin',{bank:b})).status,200);const state=f.calls.filter(x=>x[0]==='/auth').at(-1)[2].state;assert.equal((await f.ret(state)).status,200);return json(call('finish'));};
 const initial=await authorize(f.bank),oldKey=initial.connections[0].accounts[0].key;
 const now=Date.now();t.mock.method(Date,'now',()=>now+86401000);
 const other=await authorize(bank2),otherKey=other.connections.find(x=>x.institution===bank2).accounts[0].key;
 assert.equal(other.connections.find(x=>x.institution===f.bank).status,'expired');
 // Generic 400/401 or malformed/unsupported/oversized error must NOT clear local session.
 for(const response of [()=>Response.json({error:'AUTHORIZATION_NOT_PROVIDED'},{status:401}),()=>new Response('EXPIRED_SESSION',{status:401}),()=>Response.json({error:'EXPIRED_SESSION',padding:'x'.repeat(9000)},{status:401}),()=>Response.json({error:'EXPIRED_SESSION'},{status:403}),()=>Response.json({error:'UNKNOWN'},{status:400}),()=>new Response('CLOSED_SESSION',{status:400}),()=>Response.json({error:'CLOSED_SESSION',padding:'x'.repeat(9000)},{status:400}),()=>Response.json({error:'CLOSED_SESSION_OTHER'},{status:400})]){
  deleteResponse=response;const failed=await json(call('revoke',{institution:f.bank}));assert.match(failed.error,/^PROVIDER_(400|401|403)$/);assert.equal((await json(call('status'))).connections.length,2);
 }
 deleteResponse=()=>Response.json({error:terminalCode,message:'private'}, {status:terminalStatus});
 const rev=await json(call('revoke',{institution:f.bank}));assert.equal(rev.connections.length,1);assert.equal(rev.connections[0].accounts[0].key,otherKey);assert.equal(rev.connections[0].status,'active');assert.equal(rev.connections[0].until,other.connections.find(x=>x.institution===bank2).until);assert.ok(rev.connections[0].until-Date.now()>179*86400000);
 const renewed=await authorize(f.bank);assert.equal(renewed.connections.length,2);assert.equal(renewed.connections.find(x=>x.institution===f.bank).accounts[0].key,oldKey);assert.equal(renewed.connections.find(x=>x.institution===bank2).accounts[0].key,otherKey);assert.equal(renewed.connections.find(x=>x.institution===bank2).until,rev.connections[0].until);assert.equal(sessionPosts,3);assert.doesNotMatch(JSON.stringify(renewed),/private/);
});
test('already closed consent can be disconnected, unknown 401 on a non-delete request is never swallowed',async()=>{
 const f=fixture(),base=f.obj.context.bind(f.obj);let fail=false;
 f.obj.context=()=>{const c=base(),old=c.transport;c.transport=async(url,opt)=>{const p=new URL(url).pathname;if(p==='/sessions/'+f.sid&&opt.method==='delete')return Response.json({error:'CLOSED_SESSION'},{status:401});if(fail&&p==='/application')return Response.json({error:fail===400?'CLOSED_SESSION':'EXPIRED_SESSION'},{status:fail});return old(url,opt);};return c;};
 await f.call('begin',{bank:f.bank,protocol:2});await f.ret(f.calls.find(x=>x[0]==='/auth')[2].state);await f.call('finish',{protocol:2});
 assert.equal((await(await f.call('revoke',{institution:f.bank,protocol:2})).json()).connections.length,0);
 for(const status of [401,400]){fail=status;assert.deepEqual(await(await f.call('begin',{bank:f.bank,protocol:2})).json(),{error:'PROVIDER_'+status});}
});

test('opt-in pending snapshot separate from BOOK, pagination, missing date, stable references and old clients',async()=>{
 const f=fixture(),base=f.obj.context.bind(f.obj);let unavailable=false,incomplete=false,calls=0;
 f.obj.context=()=>{const c=base(),old=c.transport;c.transport=async(url,opt)=>{
 const u=new URL(url);if(u.searchParams.get('transaction_status')!=='PDNG')return old(url,opt);
 calls++;assert.equal(u.searchParams.get('date_from'),null);assert.equal(u.searchParams.get('date_to'),null);
 if(unavailable)return new Response('private failure',{status:422});
 const row={status:'PDNG',entry_reference:'01',transaction_date:f.calls.find(x=>x[3]?.includes('transaction_status=BOOK'))?.[3]&&new Date().toISOString().slice(0,10),transaction_amount:{currency:'EUR',amount:'18.0000'},credit_debit_indicator:'DBIT',remittance_information:['Courses'],transaction_id:'PRIVATE_TEMP'};
 if(!u.searchParams.get('continuation_key'))return Response.json({transactions:[row,{...row,entry_reference:undefined,transaction_date:undefined,transaction_amount:{amount:'2.00',currency:'EUR'},credit_debit_indicator:'CRDT'}],continuation_key:'pending-page2'});
 assert.equal(u.searchParams.get('continuation_key'),'pending-page2');
 return Response.json({transactions:incomplete?[{...row,transaction_amount:{currency:'USD',amount:'3.00'}}]:[{...row,entry_reference:'same-duplicated'},{...row,entry_reference:'same-duplicated'}]});
 };return c};
 const modern=(a,arg={})=>f.call(a,{protocol:2,...arg});await modern('begin',{bank:f.bank});await f.ret(f.calls.find(x=>x[0]==='/auth')[2].state);
 const state=await(await modern('finish')).json(),key=state.connections[0].accounts[0].key;
 const opts={key,institution:f.bank,balanceMode:'available',metadata:true,referenceGap:true,reconcileVersion:3};
 const legacy=await(await modern('sync',opts)).json();assert.equal(legacy.pendingRead,undefined);assert.equal(calls,0);
 const fresh=await(await modern('sync',{...opts,pendingVersion:1})).json();
 assert.equal(fresh.pendingRead.status,'complete');assert.equal(fresh.pendingRead.rows.length,4);assert.equal(fresh.pendingRead.rows[0].reference,fresh.observations[0].reference);
 assert.deepEqual(fresh.pendingRead.rows.map(r=>r.cents),[-1800,200,-1800,-1800]);assert.deepEqual(fresh.pendingRead.rows.slice(1).map(r=>r.reference),[null,null,null]);assert.equal(fresh.pendingRead.rows[1].date,null);assert.ok(!JSON.stringify(fresh).includes('PRIVATE_TEMP'));assert.equal(fresh.balance,legacy.balance);assert.equal(calls,2);
 for(const x of ['unavailable','incomplete']){unavailable=x==='unavailable';incomplete=x==='incomplete';const partial=await(await modern('sync',{...opts,pendingVersion:1})).json();assert.equal(partial.balance,legacy.balance);assert.equal(partial.observations.length,legacy.observations.length);assert.equal(partial.pendingRead.status,'unavailable');assert.equal(partial.pendingRead.reason,x);assert.equal(partial.pendingRead.rows,undefined);}
 const before=calls;const date=new Date().toISOString().slice(0,10);const history=await(await modern('history',{key,institution:f.bank,from:date,to:date,reconcileVersion:3,pendingVersion:1})).json();assert.equal(history.pendingRead,undefined);assert.equal(calls,before);
});

test('0.12.1 : demande le consentement maximal publié et conserve la date effective la plus courte ; expiration explicite',async()=>{
 const f=fixture(),base=f.obj.context.bind(f.obj),max=180*86400,actual=Date.now()+150*86400000;let expired=false;
 f.obj.context=()=>{const c=base(),old=c.transport;return {...c,transport:async(url,opt)=>{
 const p=new URL(url).pathname;
 if(p==='/aspsps'){const j=await(await old(url,opt)).json();j.aspsps[0].maximum_consent_validity=max;return Response.json(j);}
 if(p==='/sessions'&&opt.method==='post'){const j=await(await old(url,opt)).json();j.access.valid_until=new Date(actual).toISOString();return Response.json(j);}
 if(expired&&p.endsWith('/balances'))return Response.json({error:'EXPIRED_SESSION'},{status:401});
 return old(url,opt);}}};
 const start=Date.now();assert.equal((await f.call('begin',{bank:f.bank,protocol:2})).status,200);
 const auth=f.calls.find(x=>x[0]==='/auth')[2],requested=Date.parse(auth.access.valid_until);assert.ok(requested>=start+(max-61)*1000&&requested<=Date.now()+(max-59)*1000);
 await f.ret(auth.state);const active=await(await f.call('finish',{protocol:2})).json();assert.equal(active.connections[0].until,actual);assert.equal(active.connections[0].status,'active');
 expired=true;const bankKey=active.connections[0].accounts[0].key;const response=await(await f.call('sync',{protocol:2,institution:f.bank,key:bankKey})).json();assert.equal(response.error,'NO_SESSION');
 const status=await(await f.call('status',{protocol:2})).json();assert.equal(status.connections[0].status,'expired');
});

test('opt-in SDDM HMAC stable per account, different amount, no raw mandate or new field for old client',async()=>{
 const f=fixture(),base=f.obj.context.bind(f.obj),today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date()),mandate='MANDATE_SYNTHETIC_ABC';
 const row=(ref,amount,schema='SDDM')=>({status:'BOOK',entry_reference:ref,booking_date:today,transaction_amount:{amount,currency:'EUR'},credit_debit_indicator:'DBIT',reference_number:mandate,reference_number_schema:schema,remittance_information:['Netflix '+mandate]});
 const rows=[row('a','10.00'),row('b','12.00'),row('c','3.00','INTL')];
 f.obj.context=()=>{const c=base(),old=c.transport;c.transport=async(url,opt)=>new URL(url).pathname.endsWith('/transactions')?Response.json({transactions:rows}):old(url,opt);return c;};
 await f.call('begin',{bank:f.bank,protocol:2});await f.ret(f.calls.find(x=>x[0]==='/auth')[2].state);const k=(await(await f.call('finish',{protocol:2})).json()).connections[0].accounts[0].key;
 const opts={protocol:2,institution:f.bank,key:k,balanceMode:'available',metadata:true,instantBalance:true,otherBalance:true,referenceGap:true,from:today,reconcileVersion:3};
 const old=await(await f.call('sync',opts)).json(),fresh=await(await f.call('sync',{...opts,matchVersion:1})).json();
 const expected=createHmac('sha256',Buffer.from(f.env.STATE_KEY,'base64url')).update(JSON.stringify(['alfred-mandate-v1',k,mandate])).digest('base64url');
 assert.equal(fresh.observations[0].metadata.mandate_evidence,expected);assert.equal(fresh.observations[1].metadata.mandate_evidence,expected);assert.equal(fresh.observations[2].metadata.mandate_evidence,undefined);
 assert.ok(old.observations.every(x=>x.metadata.mandate_evidence===undefined));
 assert.equal(fresh.observations[0].fingerprint,old.observations[0].fingerprint);assert.equal(fresh.observations[0].reference,old.observations[0].reference);
 assert.ok(!JSON.stringify(fresh.observations.slice(0,2)).includes(mandate));
 assert.equal(fresh.balance,old.balance);
});

test('0.15.1: lost consent response is durable and never replayed, explicit resolution required',async()=>{
 const f=fixture(),base=f.obj.context.bind(f.obj);let posts=0;
 f.obj.context=()=>{const c=base(),old=c.transport;c.transport=async(url,opt)=>{
  if(new URL(url).pathname==='/sessions'&&opt.method==='post'){posts++;await old(url,opt);throw Error('synthetic response lost');}
  return old(url,opt);
 };return c};
 const modern=(a,args={})=>f.call(a,{protocol:2,...args});
 assert.equal((await modern('begin',{bank:f.bank})).status,200);
 await f.ret(f.calls.find(x=>x[0]==='/auth')[2].state);
 assert.deepEqual(await(await modern('finish')).json(),{error:'SESSION_UNKNOWN'});
 let status=await(await modern('status')).json();
 assert.deepEqual(status.pending,{institution:f.bank,ready:false,unknown:true});
 assert.equal(status.connections.length,0);
 assert.deepEqual(await(await modern('finish')).json(),{error:'SESSION_UNKNOWN'});assert.equal(posts,1);
 assert.deepEqual(await(await modern('begin',{bank:f.bank})).json(),{error:'PENDING'});
 assert.deepEqual(await(await modern('cancel',{institution:f.bank})).json(),{error:'SESSION_UNKNOWN'});
 // Legacy client cannot erase unknown consent accidentally.
 await f.call('revoke');assert.equal((await(await modern('status')).json()).pending.unknown,true);
 status=await(await modern('cancel',{institution:f.bank,acknowledgeUnknown:true})).json();
 assert.equal(status.pending,null);assert.equal(posts,1);
 assert.equal((await modern('begin',{bank:f.bank})).status,200);
});

test('0.15.1: total RPC deadline and oversized provider response never return partial bank rows',async()=>{
 const f=fixture();assert.equal((await f.call('begin',{bank:f.bank})).status,200);
 await f.ret(f.calls.find(x=>x[0]==='/auth')[2].state);
 const key=(await(await f.call('finish')).json()).accounts[0].key;
 const base=f.obj.context.bind(f.obj),realNow=Date.now;
 let mode='timeout',advance=0;
 f.obj.context=()=>{const c=base(),old=c.transport;c.transport=async(url,opt)=>{
  const u=new URL(url);
  if(mode==='size'&&u.pathname.endsWith('/balances'))return new Response('{}',{headers:{'Content-Length':String(9*1024*1024)}});
  const response=await old(url,opt);
  if(mode==='timeout'&&u.pathname.endsWith('/transactions')&&!u.searchParams.get('continuation_key'))advance=61000;
  return response;
 };return c};
 try{
  Date.now=()=>realNow()+advance;
  assert.deepEqual(await(await f.call('sync',{key})).json(),{error:'TIMEOUT'});
  assert.equal(f.calls.filter(x=>x[0].endsWith('/transactions')).length,1);
 }finally{Date.now=realNow;}
 mode='size';
 assert.deepEqual(await(await f.call('sync',{key})).json(),{error:'VOLUME'});
 const status=await(await f.call('status')).json();assert.equal(status.status,'active');
});

test('0.15.1: pending timeout preserves the complete BOOK/balance response, never asserts an empty pending list',async()=>{
 const f=fixture(),base=f.obj.context.bind(f.obj);
 f.obj.context=()=>{const c=base(),old=c.transport;c.transport=async(url,opt)=>{
  const u=new URL(url);if(u.searchParams.get('transaction_status')==='PDNG')throw new DOMException('synthetic timeout','TimeoutError');
  return old(url,opt);
 };return c};
 const modern=(a,args={})=>f.call(a,{protocol:2,...args});
 assert.equal((await modern('begin',{bank:f.bank})).status,200);await f.ret(f.calls.find(x=>x[0]==='/auth')[2].state);
 const key=(await(await modern('finish')).json()).connections[0].accounts[0].key;
 const result=await(await modern('sync',{institution:f.bank,key,pendingVersion:1})).json();
 assert.equal(result.balance,16200);assert.equal(result.entries.length,1);assert.equal(result.entries[0].cents,-1800);
 assert.equal(result.pendingRead.status,'unavailable');assert.equal(result.pendingRead.rows,undefined);
 const legacy=await(await f.call('sync',{key:'wrong'})).json();assert.deepEqual(legacy,{error:'NO_SESSION'});
});

test('in-place hostname change over identical BankOwner storage preserves session and operation identities without reauthorization',async()=>{
 const old='https://alfred.manustrozor.workers.dev',next='https://alfred-bank.manustrozor.workers.dev',f=fixture(old);
 const modern=(a,arg={})=>f.call(a,{protocol:2,...arg});
 const started=await(await modern('begin',{bank:f.bank,appReturn:true})).json();
 await f.ret(f.calls.find(x=>x[0]==='/auth')[2].state);
 const before=await(await modern('finish',{institution:f.bank,returnId:started.returnId})).json(),account=before.connections[0].accounts[0].key;
 const statement=await(await modern('sync',{institution:f.bank,key:account})).json();
 const encrypted=structuredClone([...f.kv]),calls=f.calls.length,oldKey=f.env.STATE_KEY;
 f.env.PUBLIC_ORIGIN=next;
 const call=(a,arg={},tok=key)=>worker.fetch(new Request(next+'/api/'+a,{method:'POST',headers:{Authorization:'Bearer '+tok,'Content-Type':'application/json'},body:JSON.stringify({protocol:2,...arg})}),f.env);
 assert.equal((await modern('status')).status,404);
 assert.equal((await call('status',{},'wrong')).status,401);
 const after=await(await call('status')).json();assert.deepEqual(after,before);assert.equal(f.env.STATE_KEY,oldKey);assert.deepEqual([...f.kv],encrypted);assert.equal(f.calls.length,calls);
 const same=await(await call('sync',{institution:f.bank,key:account})).json();
 assert.equal(same.entries[0].id,statement.entries[0].id);
 assert.equal(same.balance,statement.balance);
 assert.equal(f.calls.filter(x=>x[0]==='/sessions').length,1);
 assert.equal((await worker.fetch(new Request(next+'/.well-known/assetlinks.json'),f.env)).status,200);
 assert.equal((await worker.fetch(new Request(old+'/.well-known/assetlinks.json'),f.env)).status,404);
 assert.equal((await worker.fetch(new Request(next+'/app/return?state=x'),f.env)).status,404);
 // A future, explicitly requested renewal uses the new callback, verified App Link and existing protocol.
 await call('revoke',{institution:f.bank});
 const future=await(await call('begin',{bank:f.bank,appReturn:true})).json(),auth=f.calls.filter(x=>x[0]==='/auth').at(-1)[2];
 assert.equal(auth.redirect_url,next+'/callback');
 assert.match(future.returnId,/^[-\w]{43}$/);
 const ret=await worker.fetch(new Request(next+'/callback?'+new URLSearchParams({state:auth.state,code:'synthetic-code'})),f.env);
 assert.equal(ret.status,303);assert.equal(ret.headers.get('Location'),next+'/app/return');
});

test('banks RPC preserves cross-border provider logos for French institutions, excludes other countries and unsafe URLs',async()=>{
 const f=fixture(),base=f.obj.context.bind(f.obj),cross='https://enablebanking.com/brands/BE/Marque%20Fictive/';
 f.obj.context=()=>{const c=base(),old=c.transport;c.transport=async(url,opt)=>{
  const u=new URL(url);if(u.pathname!=='/aspsps')return old(url,opt);
  assert.equal(u.searchParams.get('country'),'FR');assert.equal(u.searchParams.get('service'),'AIS');assert.equal(u.searchParams.get('psu_type'),'personal');
  return Response.json({aspsps:[{name:'Banque FR',country:'FR',logo:cross},{name:'Banque FR invalide',country:'FR',logo:'https://evil.invalid/brands/BE/Marque/'},{name:'Banque BE',country:'BE',logo:cross},{name:'Banque sandbox',country:'FR',logo:cross,sandbox:true}]});
 };return c;};
 const r=await f.call('banks',{protocol:2});assert.equal(r.status,200);assert.deepEqual((await r.json()).institutions,[{name:'Banque FR',logo:cross},{name:'Banque FR invalide',logo:null}]);
});
