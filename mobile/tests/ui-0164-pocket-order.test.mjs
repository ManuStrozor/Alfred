import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {reconcilePocketOrder,relocatePocket,dragPocket,pocketSlots,pocketEdgeScroll,sameOrder,savePocketOrder} from '../src/design/pocketOrder.ts';
import {pocketOrderFor,pocketSortChoices,stableUi,validUiProfile} from '../src/design/uiProfile.ts';
import {orderPocketRows} from '../src/design/pocketListPresentation.ts';
import {budgetPrefs,saveBudgetPrefs} from '../src/data/dailyBudget.ts';
import {LiveRepository} from '../src/data/liveBank.ts';
import {MemoryAlfredRepository,emptyData} from '../src/data/repositories.ts';
const account=id=>({id,name:id,type:'checking',currency:'EUR',openingBalanceCents:10000,openingDate:'2026-01-01',savingsRules:[]});
const pocket=(id,accountId,archivedAt)=>({id,name:id,accountId,color:'#34d399',budgetFrequency:'monthly',budgetCents:1000,...(archivedAt?{archivedAt}:{} )});
const fixture=()=>({...emptyData(),accounts:[{...account('a'),pinned:true},account('b')],pockets:[pocket('a1','a'),pocket('a2','a'),pocket('a3'),pocket('b1','b'),pocket('b2','b'),pocket('dead','a','2026-12-01')]});

test('personal order survives completion grouping, new pockets append, missing IDs disappear without dropping rows',()=>{
 const rows=[{p:{id:'a'},amount:1,total:1},{p:{id:'b'},amount:0,total:1},{p:{id:'c'},amount:2,total:1},{p:{id:'d'},amount:0,total:0}];
 const prior=['c','deleted','b','c','a'],ids=rows=>rows.map(x=>x.p.id);
 assert.equal(pocketSortChoices.find(x=>x.value==='original').label,'Ordre personnalisé');
 assert.deepEqual(ids(orderPocketRows(rows,'original',prior)),['c','b','a','d']);
 assert.deepEqual(ids(orderPocketRows(rows,'completed-last',prior)),['b','d','c','a']);
 assert.deepEqual(ids(orderPocketRows(rows,'completed-first',prior)),['c','a','b','d']);
 assert.deepEqual(ids(rows),['a','b','c','d']);assert.deepEqual(prior,['c','deleted','b','c','a']);
 assert.deepEqual(reconcilePocketOrder(['x','y','z'],['z','foreign','z']),['z','x','y']);
});

test('local preference writes are per account, validated against live pockets and preserve unrelated settings, no budget mutation',async()=>{
 const data=fixture(),repo=new MemoryAlfredRepository(data),before=await repo.loadAll(),prior={...stableUi({}),hideAmounts:true,theme:'light',pocketSort:'completed-last'};
 await repo.setPreferencesJson(JSON.stringify({uiProfile:prior,unknownFuture:'keep'}));
 await savePocketOrder(repo,'a',['a1','a2','a3'],['a3','a1','a2']);
 await savePocketOrder(repo,'b',['b1','b2'],['b2','b1']);
 await saveBudgetPrefs(repo,{uiProfile:{...stableUi(budgetPrefs(await repo.getPreferencesJson())),recent:8}});
 await assert.rejects(savePocketOrder(repo,'a',['a1','a2','a3'],['a2','a1','a3']),/a changé/);
 await assert.rejects(savePocketOrder(repo,'a',['a3','a1','a2'],['b1','a1','a2']),/invalide/);
 await assert.rejects(savePocketOrder(repo,'unknown',['a1'],['a1']),/indisponible/);
 const p=stableUi(budgetPrefs(await repo.getPreferencesJson()));assert.deepEqual(p.pocketOrder,{a:['a3','a1','a2'],b:['b2','b1']});assert.equal(p.hideAmounts,true);assert.equal(p.recent,8);assert.equal(p.pocketSort,prior.pocketSort);assert.equal(JSON.parse(await repo.getPreferencesJson()).unknownFuture,'keep');assert.deepEqual(await repo.loadAll(),before);
 await repo.addPocket(pocket('a4','a'));await savePocketOrder(repo,'a',['a3','a1','a2'],['a2','a3','a1']);
 const updated=stableUi(budgetPrefs(await repo.getPreferencesJson()));assert.deepEqual(updated.pocketOrder,{a:['a2','a3','a1','a4'],b:['b2','b1']});
});

test('legacy and corrupted order entries preserve valid privacy/settings, and preference persists in SQLite',async()=>{
 const stable={...stableUi({}),hideAmounts:true,theme:'system',pocketSort:'completed-first'};
 const malformed={...stable,pocketSort:'future',pocketOrder:{a:['a1','a2'],b:['b1','b1'],c:null}};
 const clean=stableUi({uiProfile:malformed});assert.equal(clean.hideAmounts,true);assert.equal(clean.theme,'system');assert.equal(clean.pocketSort,undefined);assert.deepEqual(clean.pocketOrder,{a:['a1','a2']});assert.equal(validUiProfile(malformed),false);assert.deepEqual(pocketOrderFor(clean.pocketOrder,'toString'),[]);
 const db=new DatabaseSync(':memory:');try{
  const io={execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async fn=>{db.exec('BEGIN');try{await fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}};
  const r=new LiveRepository(io);await r.enableLive();const a=account('a');await r.addAccount(a);await r.addPocket(pocket('a1','a'));await r.addPocket(pocket('a2','a'));
  const before=await r.loadAll(),beforeOrder=before.pockets.map(x=>x.id),next=[...beforeOrder].reverse();await saveBudgetPrefs(r,{uiProfile:stable});await savePocketOrder(r,'a',beforeOrder,next);
  const reopened=new LiveRepository(io);await reopened.enableLive();const p=stableUi(budgetPrefs(await reopened.getPreferencesJson()));assert.deepEqual(p.pocketOrder,{a:next});assert.equal(p.hideAmounts,true);assert.deepEqual(await reopened.loadAll(),before);
 }finally{db.close();}
});

test('drag geometry moves adjacent variable-height rows into the held row slot, clamps at edges and scrolls near edges',()=>{
 const ids=['a','b','c','d'],heights=new Map([['a',66],['b',90],['c',52],['d',78]]),slots=pocketSlots(ids,heights);assert.ok(slots);assert.equal(pocketSlots(ids,new Map()),null);
 let result=dragPocket(ids,slots,'b',80);assert.deepEqual(result.order,['a','c','b','d']);assert.equal(result.offsets.c,-90);assert.equal(result.offsets.b,80);
 result=dragPocket(ids,slots,'b',1000);assert.deepEqual(result.order,['a','c','d','b']);assert.equal(result.offsets.b,130);assert.equal(result.offsets.d,-90);
 result=dragPocket(ids,slots,'d',-1000);assert.deepEqual(result.order,['d','a','b','c']);assert.equal(result.offsets.d,-208);assert.equal(result.offsets.a,78);
 assert.deepEqual(relocatePocket(ids,'a',2),['b','c','a','d']);assert.deepEqual(relocatePocket(ids,'unknown',2),ids);assert.equal(sameOrder(ids,ids),true);assert.equal(pocketEdgeScroll(110,220),0);assert.ok(pocketEdgeScroll(0,220)<0);assert.ok(pocketEdgeScroll(219,220)>0);assert.deepEqual(ids,['a','b','c','d']);
});

test('actual reorder panel keeps helper fixed, accumulates local moves, saves on dismissal only and retains a failed draft',async()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),src=read('src/design/PocketOrderPanel.tsx');
 assert.doesNotMatch(src,/dismissible=\{false\}/);assert.match(src,/beforeDismiss=\{beforeDismiss\} ownScroll fixedContent=/);assert.match(src,/name="menu"/);assert.match(src,/accessibilityRole="adjustable"/);assert.match(src,/onPanResponderTerminate/);assert.match(src,/removeClippedSubviews=\{false\}/);
 const el=(type,props,...children)=>({type,props:props??{},children}),values=[];let cursor=0;
 const ref=initial=>{const i=cursor++;if(!(i in values))values[i]={current:initial};return values[i];};
 const state=initial=>{const i=cursor++;if(!(i in values))values[i]=typeof initial==='function'?initial():initial;return [values[i],v=>values[i]=typeof v==='function'?v(values[i]):v];};
 class Value{constructor(v){this.value=v;}setValue(v){this.value=v;}stopAnimation(){}}
 const Animated={Value,View:'AnimatedView',timing:(value,options)=>({start(){value.setValue(options.toValue);}})};
 let tick;const bindings={React:{createElement:el},useEffect(){},useRef:ref,useState:state,Animated,AppState:{},Easing:{cubic:0,out:()=>0},PanResponder:{create:panHandlers=>({panHandlers})},ScrollView:'ScrollView',useWindowDimensions:()=>({height:600}),BottomSheet:'BottomSheet',Button:'Button',ListRow:'ListRow',Icon:'Icon',View:'View',Text:'Text',usePresentation:()=>({light:false,reduceMotion:false}),usePageReducedMotion:()=>false,dragPocket,pocketSlots,pocketEdgeScroll,reconcilePocketOrder,relocatePocket,sameOrder,setInterval:fn=>{tick=fn;return 1},clearInterval:()=>{tick=null}};
 const js=ts.transpileModule(src.slice(src.indexOf('type Item=')).replace('export function PocketOrderPanel','function PocketOrderPanel'),{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
 const f=new Function(...Object.keys(bindings),'exports',js+'\nreturn {PocketOrderPanel,Grip}')( ...Object.values(bindings),{});
 const flat=n=>Array.isArray(n)?n.flatMap(flat):n&&typeof n==='object'?[n,...flat(n.children)]:[];
 const rows=['a','b','c'].map(id=>({p:{id,name:id}}));let saves=[],closed=false,reject=false,hold=null;
 const props={accountName:'Test',rows,saving:false,close:()=>{closed=true;},persist:async(before,next)=>{saves.push([before,next]);if(hold)await hold;if(!reject)props.rows=next.map(id=>rows.find(r=>r.p.id===id));return !reject;},renderContent:r=>el('PocketBadge',{id:r.p.id})};
 const render=()=>{cursor=0;return flat(f.PocketOrderPanel(props));};
 const grip=(tree,id)=>tree.find(x=>x.type===f.Grip&&x.props.id===id).props;
 const sheet=tree=>tree.find(x=>x.type==='BottomSheet').props;
 const displayed=tree=>tree.filter(x=>x.type===f.Grip).map(x=>x.props.id);
 const requestDismiss=async tree=>{const panel=sheet(tree);if(await panel.beforeDismiss()){panel.close();return true;}return false;};
 const scrollApi={setNativeProps(){},scrollTo({y}){this.y=y;}};
 let tree=render(),scroller=tree.find(x=>x.type==='ScrollView');assert.equal(sheet(tree).dismissible,true);assert.equal(sheet(tree).ownScroll,true);assert.ok(flat(sheet(tree).fixedContent).some(x=>x.type==='Text'&&x.children.join('').includes('Glisse les poignées')));assert.ok(!flat(scroller).some(x=>x.type==='Text'&&x.children.join('').includes('Glisse les poignées')));assert.ok(!tree.some(x=>x.type==='Button')); scroller.props.ref.current=scrollApi;scroller.props.onLayout({nativeEvent:{layout:{height:120}}});scroller.props.onContentSizeChange(200,180);tree.filter(x=>x.type==='AnimatedView').forEach(x=>x.props.onLayout({nativeEvent:{layout:{height:60}}}));
 let a=grip(tree,'a');assert.ok(a.canStart('a'));a.begin('a',{nativeEvent:{locationY:22}});a.move('a',{dy:75,numberActiveTouches:1});tree=render();const cells=tree.filter(x=>x.type==='AnimatedView');assert.equal(cells[0].props.style.zIndex,10);assert.ok(cells[0].props.style.transform[0].translateY.value>0);assert.equal(cells[1].props.style.transform[0].translateY.value,-60);assert.equal(typeof tick,'function');
 a.release('a',{dy:75,numberActiveTouches:0});assert.equal(tick,null);assert.deepEqual(saves,[]);tree=render();assert.deepEqual(displayed(tree),['b','a','c']);
 let c=grip(tree,'c');c.begin('c',{nativeEvent:{locationY:22}});c.move('c',{dy:-90,numberActiveTouches:2});c.release('c',{dy:-90,numberActiveTouches:0});assert.equal(saves.length,0);assert.deepEqual(displayed(render()),['b','a','c']);
 c=grip(render(),'c');c.adjust('c',-1);tree=render();assert.deepEqual(displayed(tree),['b','c','a']);assert.equal(saves.length,0);
 // The first dismissal attempt may fail; the two completed moves stay in the draft.
 reject=true;assert.equal(await requestDismiss(tree),false);tree=render();assert.ok(flat(sheet(tree).fixedContent).some(x=>x.props.accessibilityRole==='alert'));assert.deepEqual(displayed(tree),['b','c','a']);assert.equal(closed,false);assert.deepEqual(saves,[[['a','b','c'],['b','c','a']]]);
 // Retrying while the previous write is in flight must not start another save.
 reject=false;let finish;hold=new Promise(r=>{finish=r});const attempt=requestDismiss(tree);assert.equal(await requestDismiss(render()),false);assert.equal(saves.length,2);assert.equal(closed,false);finish();assert.equal(await attempt,true);assert.equal(closed,true);assert.deepEqual(saves[1],saves[0]);
 // Acknowledged write is idempotent even if a different alert prevented the sheet from closing.
 tree=render();assert.equal(await sheet(tree).beforeDismiss(),true);assert.equal(saves.length,2);
});
