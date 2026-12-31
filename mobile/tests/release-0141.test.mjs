import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';
import {createTestAccount,recordExpense} from '../src/data/reservation.ts';
import {saveEnvelope} from '../src/data/envelopes.ts';
import {budgetDistribution} from '../src/data/budgetDistribution.ts';
import {budgetPrefs} from '../src/data/dailyBudget.ts';
import {nextPendingSnapshot} from '../src/data/bankPending.ts';
import {widgetProjection} from '../src/data/widgetProjection.ts';
import {donutColors} from '../src/design/donutPalette.ts';
import {ringSegments} from '../src/design/chartRing.ts';
import {formatEUR} from '../src/domain/money.ts';
const day='2026-12-29',read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
async function fixture(){const r=new MemoryAlfredRepository(),a=await createTestAccount(r,'Alpha',100000,day),b=await createTestAccount(r,'Beta',24000,day);await saveEnvelope(r,a,{id:'p',name:'Courses',budget:20000,frequency:'monthly',words:[]},day,true);await recordExpense(r,a,'p',5000,'Marchand',day,'debit');return {r,a,b,data:await r.loadAll()};}
test('widget: une projection par compte, même montant et géométrie du donut réel, aucun relevé ni libellé de transaction',async()=>{
 const {data,a,b}=await fixture(),prefs={...budgetPrefs(null),mainAccountId:b,pocketRules:{p:'Besoins'},operationRules:{}};
 const p=widgetProjection({data,prefs,day},false,1),v=budgetDistribution(data,day,prefs.pocketRules,{},undefined,a),arcs=ringSegments(v.slices.map(s=>({id:s.label,amount:s.amount,color:donutColors(false)[s.label]})),v.total,87,9,5);
 assert.equal(p.primaryId,b);assert.equal(p.accounts.length,2);const A=p.accounts.find(x=>x.id===a),B=p.accounts.find(x=>x.id===b);
 assert.equal(A.amount,formatEUR(v.remaining));assert.equal(B.amount,formatEUR(24000));assert.deepEqual(A.arcs,arcs.map(s=>({start:-90-s.offset/s.circumference*360,sweep:s.length/s.circumference*360,width:s.width,color:s.color})));
 const json=JSON.stringify(p);assert.doesNotMatch(json,/Marchand|externalId|openingBalanceCents|merchantPatterns|amountCents|transactions|allocation/);
});
test('confidentialité globale native: plus aucun montant formaté dans la projection, géométrie et légende conservées, thème éclairci',async()=>{
 const {data,a}=await fixture(),base=budgetPrefs(null);
 const shown=widgetProjection({data,prefs:base,day},false,1),masked=widgetProjection({data,prefs:{...base,uiProfile:{version:1,theme:'dark',hideAmounts:true,hideNavLabels:false,recent:5,reduceMotion:false}},day},false,2);
 assert.equal(masked.hideAmounts,true);assert.ok(masked.accounts.every(x=>x.amount===null&&x.legend.every(l=>l.amount===null)));
 assert.deepEqual(masked.accounts.find(x=>x.id===a).arcs,shown.accounts.find(x=>x.id===a).arcs);
 const light=widgetProjection({data,prefs:{...base,uiProfile:{version:1,theme:'system',hideAmounts:false,hideNavLabels:false,recent:5,reduceMotion:false}},day},true,3);assert.equal(light.light,true);assert.equal(light.accounts[0].legend[0].color,donutColors(true).Besoins);
});
test('compte retiré, masqué, exclu ou bancaire sans référence : jamais de substitution ni zéro inventé',async()=>{
 const {data,a,b}=await fixture(),base=budgetPrefs(null),missing={...data.accounts[0],id:'eb:'+'A'.repeat(43)};
 let p=widgetProjection({data:{...data,accounts:[...data.accounts,missing]},prefs:{...base,hiddenAccountIds:[a]},day},false,1);assert.deepEqual(p.accounts.map(x=>x.id),[b]);
 p=widgetProjection({data:{...data,accounts:data.accounts.map(x=>({...x,excludedFromBudget:true}))},prefs:base,day},false,2);assert.equal(p.primaryId,null);assert.deepEqual(p.accounts,[]);
 p=widgetProjection({data:{...data,accounts:data.accounts.filter(x=>x.id!==b),transactions:[],pockets:[],allocations:[]},prefs:base,day},false,3);assert.equal(p.accounts[0].id,a);
});
test('solde réellement nul et déficit distingués ; déficit jamais arc Reste',async()=>{
 const r=new MemoryAlfredRepository(),a=await createTestAccount(r,'Vide',0,day),b=await createTestAccount(r,'Déficit',-1000,day);
 const p=widgetProjection({data:await r.loadAll(),prefs:budgetPrefs(null),day},false,1),A=p.accounts.find(x=>x.id===a),B=p.accounts.find(x=>x.id===b);
 assert.equal(A.amount,'0,00 €');assert.equal(A.negative,false);assert.equal(A.arcs.length,0);
 assert.equal(B.amount,'−10,00 €');assert.equal(B.negative,true);assert.equal(B.arcs.length,0);
});
test('autorisation provisoire et comptabilisation : même projection sans double comptage',()=>{
 const id='eb:'+'B'.repeat(43),ref='C'.repeat(43),observedAt=day+'T12:00:00Z',row={reference:ref,date:day,label:'Marchand',cents:-5000,metadata:{}};
 const account={id,name:'Banque fictive',type:'checking',currency:'EUR',openingDate:'2026-12-01',openingBalanceCents:0,savingsRules:[]};
 const balance={balanceType:'ITBD',amountCents:100000,asOf:day,observedAt};
 const base={accounts:[account],pockets:[],allocations:[],transactions:[],transfers:[],recurring:[],bankBalanceReferences:{[id]:balance},bankPending:{[id]:nextPendingSnapshot(undefined,{status:'complete',rows:[row],observedAt})}};
 const booked={...base,transactions:[{id:'one',accountId:id,externalId:ref,date:day,label:'Marchand',status:'booked',source:'bank',amountCents:-5000,pocketAssignments:[]}],bankBalanceReferences:{[id]:{...balance,amountCents:95000}}};
 const make=data=>widgetProjection({data,prefs:budgetPrefs(null),day},false,1).accounts[0];
 assert.deepEqual(make(base),make(booked));assert.equal(make(base).amount,'950,00 €');assert.equal(make(base).bankDay,day);
});
test('widget natif : configuration explicite, montants masqués par défaut, date civile, navigation et déclaration',()=>{
 const p=read('native/widget/DonutWidgetProvider.java'),s=read('native/widget/DonutWidgetStore.java'),config=read('native/widget/DonutWidgetConfigActivity.java'),manifest=read('plugins/withAlfredWidget.js'),xml=read('native/widget/xml/alfred_donut_widget.xml'),j=read('JalonDeux.tsx');
 assert.match(s,/getBoolean\("show:"\+id,false\)/);assert.match(s,/!p.optBoolean\("hideAmounts",true\)/);assert.match(s,/parisDay\(\).equals/);
 assert.match(config,/RESULT_CANCELED/);assert.match(config,/RESULT_OK/);assert.match(config,/group.getCheckedRadioButtonId\(\)!=-1/);
 assert.match(p,/FLAG_IMMUTABLE/);assert.match(p,/setContentDescription/);assert.match(p,/a==null/);assert.match(p,/OPTION_APPWIDGET_SIZES/);assert.match(p,/w>=220&&w>=h\*1.35/);assert.match(p,/setAndAllowWhileIdle/);
 assert.doesNotMatch(p,/https?:\/\/|bankRefresh|Log\./);assert.match(manifest,/AlfredWidgetPackage/);assert.match(manifest,/@xml\/alfred_donut_widget/);assert.match(xml,/widgetCategory="home_screen"/);assert.match(xml,/resizeMode="horizontal\|vertical"/);
 assert.match(j,/publishDonutWidget\(s\)/);assert.match(j,/await trackWidget\(invalidateDonutWidget\(\)\)/);assert.match(j,/showRoute\(\{kind:'widget',section:'home',scope:allowed\?account:undefined\}\)/);
});
