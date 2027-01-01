import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {pocketListRow,orderPocketRows} from '../src/design/pocketListPresentation.ts';
import {progressRatio} from '../src/design/pocketAppearance.ts';
import {pocketSortChoices,stableUi,pocketOrderFor} from '../src/design/uiProfile.ts';
import {savePocketOrder} from '../src/design/pocketOrder.ts';
import {createBudgetProjection} from '../src/data/bankPending.ts';
import {goalProgress} from '../src/data/goals.ts';
import {budgetPrefs,saveBudgetPrefs} from '../src/data/dailyBudget.ts';
import {LiveRepository} from '../src/data/liveBank.ts';
import {emptyData,MemoryAlfredRepository} from '../src/data/repositories.ts';

const day='2027-01-01',accountId='a';
const pocket=(id,frequency,cents,extra={})=>({id,name:id,accountId,color:'#34d399',budgetFrequency:frequency,budgetCents:cents,...extra});
const alloc=(pocketId,amountCents)=>({id:'fund_'+pocketId,pocketId,date:'2026-12-01',amountCents,source:'manual'});
const debit=(pocketId,amountCents,goalTransfer=false)=>({id:'debit_'+pocketId,accountId,date:'2026-12-30',amountCents:-amountCents,label:pocketId,source:'bank',status:'booked',pocketAssignments:[{pocketId,amountCents,...(goalTransfer?{goalTransfer:true}:{})}]});
const fixture=()=>({
 ...emptyData(),accounts:[{id:accountId,name:'Compte test',type:'checking',currency:'EUR',openingBalanceCents:100000,openingDate:'2026-01-01',savingsRules:[]}],
 pockets:[
  pocket('terminée','monthly',1000),pocket('ouverte','weekly',1000),pocket('annuelle complète','yearly',12000,{schedule:{rule:'A12-31',since:'2026-01-01'}}),
  pocket('annuelle partielle','yearly',12000,{schedule:{rule:'A12-31',since:'2026-01-01'}}),
  pocket('ancienne annuelle','yearly',10000),pocket('objectif atteint','goal',undefined,{targetCents:10000}),
  pocket('objectif ouvert','goal',undefined,{targetCents:10000}),pocket('vide','monthly',0),pocket('dépassée','monthly',1000),
 ],
 allocations:[alloc('terminée',1000),alloc('ouverte',1000),alloc('ancienne annuelle',10000),alloc('objectif atteint',10000),alloc('objectif ouvert',4000),alloc('dépassée',1000)],
 transactions:[debit('terminée',1000),debit('ouverte',400),debit('ancienne annuelle',1000),debit('objectif atteint',10000,true),debit('objectif ouvert',1000,true),debit('dépassée',1200)],
 renewals:[{accountId,month:'2026-12',day:'2026-12-01',until:'2027-01-28',pockets:[],previousToday:[],annual:[{id:'annuelle complète',due:'2027-12-31',amount:12000},{id:'annuelle partielle',due:'2027-12-31',amount:6000}]}]
});

test('completed pockets default to end, stable across budgets, annual provisions and cumulative goals; no data write',()=>{
 const d=fixture(),before=structuredClone(d),projection=createBudgetProjection(d,day,{schedule:{accountId,dayOfMonth:28},excludeUnavailable:true});
 const rows=d.pockets.map(p=>pocketListRow(d,p,day,undefined,undefined,projection));
 assert.deepEqual(rows.map(r=>[r.amount,r.total,progressRatio(r.amount,r.total)]),[
  [1000,1000,1],[400,1000,.4],[12000,12000,1],[6000,12000,.5],[9000,10000,.9],
  [10000,10000,1],[4000,10000,.4],[0,0,0],[1200,1000,1]
 ]);
 // Old annual pockets without a calendar rule display reserved money in both
 // the subtitle and bar, not the preceding consumption.
 assert.match(rows[4].subtitle,/90,00.*100,00.*mis de côté/);
 const ids=rows=>rows.map(r=>r.p.id);
 assert.deepEqual(ids(orderPocketRows(rows)),['ouverte','annuelle partielle','ancienne annuelle','objectif ouvert','vide','terminée','annuelle complète','objectif atteint','dépassée']);
 assert.deepEqual(ids(orderPocketRows(rows,'completed-first')),['terminée','annuelle complète','objectif atteint','dépassée','ouverte','annuelle partielle','ancienne annuelle','objectif ouvert','vide']);
 assert.deepEqual(ids(orderPocketRows(rows,'original')),ids(rows));
 // A no-budget pocket with overspend is still an active warning, rather
 // than being moved among normally finished (positive-budget) pockets.
 const zeroOverspent={...rows[7],amount:100};
 assert.equal(progressRatio(zeroOverspent.amount,zeroOverspent.total),1);
 assert.deepEqual(ids(orderPocketRows([rows[0],zeroOverspent])),['vide','terminée']);
 // Sharing the existing immutable projection avoids reconstructing bank
 // transactions for each goal, without changing its old displayed figures.
 for(const row of rows.filter(r=>r.p.budgetFrequency==='goal')){
  const original=goalProgress(d,row.p,day,undefined,undefined);
  assert.deepEqual([row.amount,row.total],[original.saved,original.target]);
 }
 assert.deepEqual(d,before);
 assert.deepEqual(ids(rows),before.pockets.map(p=>p.id));
});

test('pocket sort setting is optional in old profiles, durable in SQLite and coexists with other settings',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
  const io={execAsync:async s=>db.exec(s),runAsync:async(s,a=[])=>db.prepare(s).run(...a),getAllAsync:async(s,a=[])=>db.prepare(s).all(...a),withTransactionAsync:async fn=>{db.exec('BEGIN');try{await fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}};
  const r=new LiveRepository(io);await r.enableLive();
  const prior={...stableUi({}),hideAmounts:true,hideNavOnScroll:true,theme:'light'};
  assert.equal(prior.pocketSort??'completed-last','completed-last');
  await r.setPreferencesJson(JSON.stringify({uiProfile:prior,unknownFuture:'keep',dailyGoalEuros:10}));
  const oldData=await r.loadAll();
  for(const {value} of pocketSortChoices){
   await saveBudgetPrefs(r,{uiProfile:{...stableUi(budgetPrefs(await r.getPreferencesJson())),pocketSort:value}});
   const reopened=new LiveRepository(io);await reopened.enableLive();
   const raw=await reopened.getPreferencesJson(),p=stableUi(budgetPrefs(raw));
   assert.equal(p.pocketSort,value);assert.deepEqual({...p,pocketSort:undefined},{...prior,pocketSort:undefined});
   assert.equal(JSON.parse(raw).unknownFuture,'keep');assert.deepEqual(await reopened.loadAll(),oldData);
  }
  await saveBudgetPrefs(r,{uiProfile:{...stableUi(budgetPrefs(await r.getPreferencesJson())),recent:3}});
  assert.equal(stableUi(budgetPrefs(await r.getPreferencesJson())).pocketSort,'completed-first');
  await assert.rejects(saveBudgetPrefs(r,{uiProfile:{...prior,pocketSort:'invalid'}}),/invalide/);
  // A stale/future/invalid stored value must not erase the user's theme or
  // privacy settings; only sorting falls back to the default.
  await r.setPreferencesJson(JSON.stringify({uiProfile:{...prior,pocketSort:'future-sort'}}));
  assert.deepEqual(stableUi(budgetPrefs(await r.getPreferencesJson())),prior);
 }finally{db.close();}
});

test('actual Android pocket list uses shared bar, selector and stable sort; personalized badges unchanged',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),j=read('JalonDeux.tsx'),form=j.slice(j.indexOf('function PocketForm'),j.indexOf('function Expense(')),chart=read('src/design/Charts.tsx'),theme=read('src/design/nativeTheme.tsx');
 assert.match(form,/<Selector label="Tri des pochettes" value=\{sort\} choices=\{pocketSortChoices\}/);
 assert.match(form,/orderPocketRows\(row.view.pockets.map\(p=>pocketListRow\(/);
 assert.match(form,/saveBudgetPrefs\(r,\{uiProfile:\{\.\.\.current,pocketSort:value\}\}\)/);
 assert.match(form,/<Progress amount=\{amount\} total=\{total\}\/>/);
 assert.equal([...form.matchAll(/<Progress [^<]*?\/>/g)].length,7);
 assert.doesNotMatch(form,/<Progress [^<]*?color=/);
 assert.match(chart,/Progress\(\{amount,total,color='#818cf8'\}/);
 assert.match(chart,/backgroundColor:amount>total\?'#f87171':color/);
 assert.match(theme,/'#818cf8':'#6366f1'/);
 assert.match(j,/function PocketBadge[^\n]*borderColor:pocketColor\(p\)/);
});

test('PocketList renders selected sort, opens real selector, saves the fresh profile and rerenders without changing the model',async()=>{
 const j=readFileSync(new URL('../JalonDeux.tsx',import.meta.url),'utf8'),selectorSrc=readFileSync(new URL('../src/design/Selectors.tsx',import.meta.url),'utf8');
 // Exercise JSX functions from the actual entry and shared bottom sheet
 // with a light React seam (similar to the display-settings suite).
 const element=(type,props,...children)=>({type,props:props??{},children});
 const seam=()=>{
  const values=[];let index=0;
  return {React:{createElement:element,Fragment:'Fragment'},render(fn,props){index=0;return fn(props)},useState(initial){const i=index++;if(!(i in values))values[i]=initial;return [values[i],v=>{values[i]=typeof v==='function'?v(values[i]):v}]},useEffect(){}};
 };
 const main=seam(),sheet=seam(),load=(src,bindings,expr)=>{
  const code=ts.transpileModule(src,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
  return new Function(...Object.keys(bindings),'exports',code+'\nreturn '+expr)(...Object.values(bindings),{});
 };
 const labels=['List','ListRow','CardTitle','EmptyState','View','Text','PocketBadge','Progress','Button','PocketEditor','BottomSheet','SearchField','Link','PocketOrderPanel'];
 const mocks=Object.fromEntries(labels.map(k=>[k,k]));
 const list=load(j.slice(j.indexOf('function PocketList('),j.indexOf('function Expense(')),{
  React:main.React,useState:main.useState,useEffect:main.useEffect,...mocks,Selector:'Selector',stableUi,pocketSortChoices,pocketOrderFor,budgetPrefs,saveBudgetPrefs,savePocketOrder,pocketListRow,orderPocketRows,estimatedPayday:()=>undefined,s:{}
 },'PocketList');
 const selector=load(selectorSrc.slice(selectorSrc.indexOf('export type SelectOption')).replace('export function Selector','function Selector'),{
  React:sheet.React,useState:sheet.useState,...mocks
 },'Selector');
 const flatten=n=>Array.isArray(n)?n.flatMap(flatten):n&&typeof n==='object'?[n,...flatten(n.children)]:[];
 const d=fixture(),before=structuredClone(d),r=new MemoryAlfredRepository(d),prior={...stableUi({}),hideAmounts:true,theme:'light'};
 await r.setPreferencesJson(JSON.stringify({uiProfile:prior}));
 let finished=Promise.resolve(),writes=0;
 const props={row:{account:d.accounts[0],view:{pockets:d.pockets}},data:d,day,projection:createBudgetProjection(d,day),prefs:budgetPrefs(await r.getPreferencesJson()),saving:false,save(fn){
  writes++;return finished=fn(r).then(async()=>{props.prefs=budgetPrefs(await r.getPreferencesJson());return true});
 }};
 const render=()=>main.render(list,props),selectorOf=tree=>flatten(tree).find(n=>n.type==='Selector');
 const renderedIds=tree=>flatten(tree).filter(n=>n.type==='PocketBadge').map(n=>n.props.p.id);
 let tree=render();assert.equal(selectorOf(tree).props.value,'completed-last');assert.equal(renderedIds(tree).at(-1),'dépassée');
 let panel=sheet.render(selector,selectorOf(tree).props);
 flatten(panel).find(n=>n.type==='ListRow').props.onPress();
 panel=sheet.render(selector,selectorOf(tree).props);
 const selected=flatten(panel).find(n=>n.type==='ListRow'&&n.props.accessibilityState?.checked);assert.ok(selected);
 // Concurrent edit before selecting a sort is preserved by the write lane.
 await saveBudgetPrefs(r,{uiProfile:{...prior,recent:8}});
 const option=flatten(panel).filter(n=>n.type==='ListRow'&&n.props.accessibilityRole==='radio')[2];assert.ok(option);
 option.props.onPress();await finished;
 assert.equal(writes,1);tree=render();assert.equal(selectorOf(tree).props.value,'completed-first');assert.equal(renderedIds(tree)[0],'terminée');
 assert.equal(stableUi(props.prefs).recent,8);assert.equal(stableUi(props.prefs).hideAmounts,true);
 selectorOf(tree).props.set('completed-first');assert.equal(writes,1);
 selectorOf(tree).props.set('original');await finished;
 assert.deepEqual(renderedIds(render()),d.pockets.map(p=>p.id));
 const normal=render();assert.equal(flatten(normal).some(n=>n.type==='PocketOrderPanel'),false);
 flatten(normal).find(n=>n.type==='Link'&&n.props.label==='Réorganiser').props.run();
 const mode=flatten(render()).find(n=>n.type==='PocketOrderPanel');assert.ok(mode);
 const ids=mode.props.rows.map(row=>row.p.id),moved=[ids.at(-1),...ids.slice(0,-1)];
 await mode.props.persist(ids,moved);await finished;assert.deepEqual(stableUi(props.prefs).pocketOrder.a,moved);assert.equal(selectorOf(render()).props.value,'original');
 mode.props.close();assert.deepEqual(renderedIds(render()),moved);
 selectorOf(render()).props.set('completed-last');await finished;assert.equal(renderedIds(render()).at(5),'dépassée');
 assert.deepEqual(d,before);assert.deepEqual(await r.loadAll(),await new MemoryAlfredRepository(d).loadAll());
});
