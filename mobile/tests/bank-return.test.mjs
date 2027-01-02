import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {appReturnOrigin,finalBankOrigin,isBankReturn,validBankReturn,completeBankReturn} from '../src/data/bankReturn.ts';
const marker={origin:appReturnOrigin,institution:'Test Bank',returnId:'A'.repeat(43)};
test('wake only exact clean links, local scope required, no untrusted URL data',()=>{
 assert.ok(isBankReturn(appReturnOrigin+'/app/return'));assert.ok(isBankReturn(finalBankOrigin+'/app/return'));assert.ok(validBankReturn({...marker,origin:finalBankOrigin},finalBankOrigin));assert.equal(validBankReturn(marker,finalBankOrigin),false);assert.equal(isBankReturn(finalBankOrigin+'/app/return?code=x'),false);assert.ok(isBankReturn('alfred-prive://bank-return'));
 for(const u of [null,appReturnOrigin+'/app/return?state=x',appReturnOrigin+'/callback',appReturnOrigin+'/app/return#token',appReturnOrigin+'.invalid/app/return','alfred-prive://bank-return?code=x'])assert.equal(isBankReturn(u),false);
 assert.ok(validBankReturn(marker,appReturnOrigin));assert.equal(validBankReturn(marker,'https://other.invalid'),false);assert.equal(validBankReturn({...marker,returnId:'wrong'},appReturnOrigin),false);
});
test('foreground and deep link complete only the expected paired authorization, once',async()=>{
 let calls=0,state={pending:{institution:marker.institution,returnId:marker.returnId,ready:false},connections:[]};
 const status=async()=>state,finish=async args=>{calls++;assert.deepEqual(args,{institution:marker.institution,returnId:marker.returnId});state={pending:null,connections:[{institution:marker.institution,status:'active'}]};return state};
 assert.equal((await completeBankReturn(marker,status,finish)).done,false);assert.equal(calls,0);
 state.pending.ready=true;const r=await completeBankReturn(marker,status,finish);assert.equal(r.done,true);assert.equal(r.connected,true);assert.equal(calls,1);
 assert.equal((await completeBankReturn(marker,status,finish)).connected,true);assert.equal(calls,1);
 state={pending:{institution:marker.institution,returnId:'B'.repeat(43),ready:true},connections:[]};assert.equal((await completeBankReturn(marker,status,finish)).connected,false);assert.equal(calls,1);
 state={pending:null,connections:[]};assert.equal((await completeBankReturn(marker,status,finish)).done,true);assert.equal(calls,1);
});
test('actual Android entry and configuration wire cold start, foreground and exact signed App Link with manual fallback',()=>{
 const app=JSON.parse(readFileSync(new URL('../app.json',import.meta.url)));assert.deepEqual(app.expo.android.intentFilters.filter(f=>f.data.some(d=>d.path==='/app/return')),['alfred-bank.manustrozor.workers.dev','alfred.manustrozor.workers.dev'].map(host=>({action:'VIEW',autoVerify:true,data:[{scheme:'https',host,path:'/app/return'}],category:['BROWSABLE','DEFAULT']})));
 const panel=readFileSync(new URL('../LiveBankPanel.tsx',import.meta.url),'utf8'),screen=readFileSync(new URL('../JalonDeux.tsx',import.meta.url),'utf8'),entry=readFileSync(new URL('../jalon2.js',import.meta.url),'utf8');
 assert.match(entry,/JalonDeux/);assert.match(screen,/<LiveBankPanel[^>]*refreshRef=\{bankRefresh\} onReturn=/);assert.match(panel,/Linking.getInitialURL/);assert.match(panel,/Linking.addEventListener\('url'/);assert.match(panel,/AppState.addEventListener\('change'/);assert.match(panel,/handledResume.current===resume/);assert.match(panel,/savedBankReturn\(x.origin\)/);assert.match(panel,/saveBankReturn\(\{origin:pair.origin,institution:name,returnId:r.returnId\}\)/);assert.match(panel,/Terminer la connexion/);
});
test('pull refresh: explicit gesture shares bank latch, local refresh runs independently; no polling bank from AppState',()=>{
 const panel=readFileSync(new URL('../LiveBankPanel.tsx',import.meta.url),'utf8'),screen=readFileSync(new URL('../JalonDeux.tsx',import.meta.url),'utf8'),loader=readFileSync(new URL('../src/design/PullLoader.tsx',import.meta.url),'utf8');
 assert.match(screen,/if\(pull\)\{\s*pullInFlight.current=true/);assert.match(screen,/bankRefresh.current\?\.sync\(\(\)=>settlePull\(true\)\)/);assert.ok(screen.indexOf('bankRefresh.current?.sync(')<screen.indexOf('await lifecycle.current.refresh()'));assert.match(screen,/finally\{pullInFlight.current=false;settlePull\(false\);\}\s*return;/);assert.match(screen,/lastCalendarDay.current!==today\(\)/);assert.match(screen,/AppState.addEventListener\('change',state=>\{if\(state==='active'\)\{if\(lifecycle.current\)void refresh\(\);else if\(!busy.current\)void initialize\(\);/);
 assert.match(panel,/useImperativeHandle\(refreshRef/);assert.match(panel,/if\(latch.current\|\|locked\)/);assert.match(panel,/syncAll\(await refresh\(pair\),onStart\)/);assert.match(panel,/claimBankRead\(a.key\)/);
 assert.match(loader,/FeGaussianBlur stdDeviation=\{1.6\}/);assert.match(loader,/duration:900/);assert.match(loader,/Animated.delay\(200\)/);assert.match(loader,/rgba\(0,0,0,0.6\)/);
});

test('Android pull owns native gesture without stock RefreshControl, gray trace and original colored animation',()=>{
 const screen=readFileSync(new URL('../JalonDeux.tsx',import.meta.url),'utf8'),loader=readFileSync(new URL('../src/design/PullLoader.tsx',import.meta.url),'utf8'),surface=readFileSync(new URL('../src/design/PullSurface.tsx',import.meta.url),'utf8'),native=readFileSync(new URL('../native/pull/AlfredPullPackage.java',import.meta.url),'utf8');
 assert.doesNotMatch(screen,/RefreshControl/);assert.match(screen,/<PullSurface/);assert.match(screen,/overScrollMode="never"/);assert.match(screen,/e\.nativeEvent\.phase==='release'&&e\.nativeEvent\.armed/);assert.doesNotMatch(screen,/setPullProgress/);assert.match(surface,/requireNativeComponent<Props>\('AlfredPullSurface'\)/);assert.match(native,/canScrollVertically\(-1\)/);assert.match(native,/gesture.release\(dy,pullEnabled\)/);assert.match(native,/MotionEvent.ACTION_CANCEL/);assert.match(loader,/stroke="url\(#alfredPull\)"/);
 const trace=readFileSync(new URL('../native/pull/PullTrace.java',import.meta.url),'utf8'),geometry=readFileSync(new URL('../native/pull/PullGesture.java',import.meta.url),'utf8');assert.match(trace,/Color\.rgb\(176,176,194\)/);assert.match(trace,/paint\.setStrokeWidth\(7f\)/);assert.match(geometry,/THRESHOLD = 300f/);assert.match(geometry,/distance \/ THRESHOLD/);
 const original=JSON.parse(readFileSync(new URL('./fixtures/original-logo.json',import.meta.url),'utf8'));for(const name of ['Mark','Shield']){const path=loader.match(new RegExp("const "+name+"='([^']+)'"))[1];assert.equal(path,original[name],name+' exact');const commands=[...trace.matchAll(new RegExp(name.toLowerCase()+'\\.(moveTo|cubicTo|lineTo)\\(([^)]+)\\);','g'))].map(m=>({moveTo:'M',cubicTo:'C',lineTo:'L'})[m[1]]+' '+m[2].replace(/,/g,' ')).join(' ');assert.equal(commands,path,name+' natif exact');}
});
