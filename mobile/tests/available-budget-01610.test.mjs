import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {reservationFigures,availableBudgetFigures} from '../src/design/availableBudgetFigures.ts';
import {reservationView,euroPortfolio,monthlyBudgetPortfolio} from '../src/data/reservation.ts';
import {createBudgetProjection,nextPendingSnapshot} from '../src/data/bankPending.ts';
import {budgetDistribution} from '../src/data/budgetDistribution.ts';
import {budgetRules} from '../src/data/dailyBudget.ts';
import {formatEUR} from '../src/domain/money.ts';
import {frenchDate} from '../src/domain/calendar.ts';
import * as privacy from '../src/design/privacy.ts';
import * as appearance from '../src/design/pocketAppearance.ts';
import {donutColors} from '../src/design/donutPalette.ts';
import {stableUi} from '../src/design/uiProfile.ts';

const day='2026-12-25',time=day+'T12:00:00Z';
const accountId='eb:'+'A'.repeat(43),account={id:accountId,type:'checking',name:'Compte test A',currency:'EUR',openingDate:'2026-12-01',openingBalanceCents:0,savingsRules:[]};
const pocket={id:'p',accountId,name:'Courses',color:'#123456',budgetFrequency:'once',budgetCents:24000,merchantPatterns:[]};
const allocation={id:'a',pocketId:pocket.id,amountCents:24000,date:'2026-12-01',source:'manual'};
const expense={id:'flow-x',accountId,label:'Prévu',kind:'expense',amountCents:-6000,startDate:'2026-12-27',endDate:'2026-12-27',intervalMonths:1,budgetRule:'Besoins'};
const pending={reference:'B'.repeat(43),date:day,label:'Marchand',cents:-5000,metadata:{}};
function fixture(type='ITBD',rows=[pending],amount=90000){return {accounts:[account],pockets:[pocket],allocations:[allocation],transactions:[],transfers:[],recurring:[expense],bankBalanceReferences:{[accountId]:{balanceType:type,amountCents:amount,asOf:day,observedAt:time}},bankPending:{[accountId]:nextPendingSnapshot(undefined,{status:'complete',rows,observedAt:time})}};}
function show(d){const type=d.bankBalanceReferences?.[accountId]?.balanceType,project=createBudgetProjection(d,day,{excludeUnavailable:true});const view=reservationView(d,accountId,day,undefined,project),v=budgetDistribution(d,day,{}, {},undefined,accountId,project);const lines=availableBudgetFigures(reservationFigures(view,type),true);assert.equal(v.remaining,view.unallocatedCents);assert.equal(lines.at(-1).amount,v.remaining);return {view,lines,v};}
const values=(lines)=>lines.map(x=>x.amount);

test('budget breakdown uses exactly the projected balance, pending correction, pocket and planned reserves, and total',()=>{
 const {lines}=show(fixture());assert.deepEqual(lines.map(x=>x.label),['Solde communiqué par la banque','Opérations en attente','Solde après opérations','Réservé en pochettes','Dépenses prévues réservées','Reste disponible']);
 assert.deepEqual(values(lines),[90000,-5000,85000,-24000,-6000,55000]);assert.equal(lines[0].amount+lines[1].amount,lines[2].amount);assert.equal(lines[2].amount+lines[3].amount+lines[4].amount,lines[5].amount);
 const credit=show(fixture('ITBD',[{...pending,cents:10000}])).lines;
 assert.deepEqual(values(credit),[90000,10000,100000,-24000,-6000,70000]);
 for(const type of ['ITAV','CLAV','XPCD','OTHR']){
  const {lines}=show(fixture(type,[pending],85000));assert.deepEqual(values(lines),[85000,-24000,-6000,55000]);assert.equal(lines[0].label,type==='ITAV'||type==='CLAV'?'Solde disponible bancaire':'Solde communiqué par la banque');
 }
 const {lines:loss}=show(fixture('ITAV',[],10000));assert.deepEqual(values(loss),[10000,-24000,-6000,-20000]);
 const d=fixture('ITAV',[],0);d.pockets=[];d.allocations=[];d.recurring=[];assert.deepEqual(values(show(d).lines),[0,0,0]);
 const local={...fixture('ITAV',[],90000),accounts:[{...account,openingBalanceCents:90000}],bankBalanceReferences:{},bankPending:{}};
 assert.equal(show(local).lines[0].label,'Sur le compte');
});
test('existing account details still show reserves as positive, same total and same labels',()=>{
 const d=fixture('ITAV',[],90000),view=show(d).view,lines=availableBudgetFigures(reservationFigures(view,'ITAV'));
 assert.deepEqual(lines.map(x=>x.label),['Solde disponible bancaire','Réservé en pochettes','Dépenses prévues réservées','Budget disponible']);
 assert.deepEqual(values(lines),[90000,24000,6000,60000]);
});
test('unavailable, excluded and savings rows never supply a donut breakdown',()=>{
 const d=fixture('ITAV',[],90000),excluded={...account,id:'excluded',excludedFromBudget:true},savings={...account,id:'saving',type:'bank_savings'},future={...account,id:'future'};
 d.accounts=[account,excluded,savings,future];d.bankBalanceReferences[future.id]={amountCents:5000,balanceType:'ITAV',asOf:'2026-12-26',observedAt:time};
 const project=createBudgetProjection(d,day,{excludeUnavailable:true}),portfolio=monthlyBudgetPortfolio(d,day,euroPortfolio(d,day,undefined,project));
 assert.deepEqual(portfolio.rows.map(x=>x.account.id),[accountId]);
});

// Exercise the real BudgetDonutPage and shared Figures entry points, not a
// duplicate mockup. Only React Native rendering/gesture plumbing is stubbed.
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const element=(type,props,...children)=>({type,props:props??{},children});
const visit=n=>Array.isArray(n)?n.flatMap(visit):n&&typeof n==='object'?[n,...visit(n.children)]:[];
const all=(n,t)=>visit(n).filter(x=>x.type===t),first=(n,t)=>all(n,t)[0];
const text=n=>Array.isArray(n)?n.map(text).join(''):n&&typeof n==='object'?text(n.children):typeof n==='string'||typeof n==='number'?String(n):'';
function harness(input){
 const slots=[];let i=0;
 const React={createElement:element,Fragment:'Fragment',useState(initial){const n=i++;if(!(n in slots))slots[n]=initial;return [slots[n],v=>{slots[n]=typeof v==='function'?v(slots[n]):v}]}};
 const j=read('JalonDeux.tsx'),source=j.slice(j.indexOf('function Figures('),j.indexOf('const euroInput='))+j.slice(j.indexOf('type DrillNode='),j.indexOf('function BudgetDonut(props'));
 const compiled=ts.transpileModule('import React,{useState} from "react";'+source+'\nexport {BudgetDonutPage,Figures};',{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,module={exports:{}};
 const bindings={View:'View',Text:'Text',ListRow:'ListRow',ChartRing:'ChartRing',RingLegendTransition:'RingLegendTransition',BottomSheet:'BottomSheet',donutColors,budgetRules,stableUi,pocketPalette:appearance.pocketPalette,validColor:appearance.validColor,formatEUR,frenchDate,availableBudgetFigures,reservationFigures,s:{}};
 new Function('require','exports','module',...Object.keys(bindings),compiled)(id=>{assert.equal(id,'react');return React},module.exports,module,...Object.values(bindings));
 return {render(){i=0;return module.exports.BudgetDonutPage(input)},figures(tree){const component=all(tree,module.exports.Figures)[0];assert.ok(component);return module.exports.Figures(component.props)}};
}
test('center, Reste legend, close, and deeper back open the same correct account breakdown without disturbing drill-down',()=>{
 const d=fixture('ITBD'),{view,v}=show(d),h=harness({prefs:{},v,row:{account,view},balanceType:'ITBD'});
 let tree=h.render(),ring=first(tree,'ChartRing');assert.equal(ring.props.onBack,undefined);ring.props.onCenter();
 tree=h.render();let sheet=first(tree,'BottomSheet');assert.equal(sheet.props.title,'Reste disponible');assert.ok(text(sheet).includes(account.name));
 const displayed=all(h.figures(sheet),'Text').map(text);assert.ok(displayed.includes(formatEUR(55000)));assert.ok(displayed.includes(formatEUR(-5000)));assert.ok(displayed.includes(formatEUR(-24000)));assert.ok(displayed.includes(formatEUR(-6000)));
 // The center and row do not change balances and the theme text filter still masks explicit € tokens.
 assert.ok(displayed.filter(t=>t.includes('€')).every(t=>!/[0-9]/.test(privacy.maskMoneyText(t))));sheet.props.close();tree=h.render();assert.equal(first(tree,'BottomSheet'),undefined);
 const legend=all(tree,'ListRow').find(r=>r.props.accessibilityLabel.startsWith('Reste ·'));legend.props.onPress();tree=h.render();assert.deepEqual(all(h.figures(first(tree,'BottomSheet')),'Text').map(text),displayed);first(tree,'BottomSheet').props.close();tree=h.render();
 const category=all(tree,'ListRow').find(r=>r.props.accessibilityLabel.startsWith('Besoins ·'));category.props.onPress();tree=h.render();ring=first(tree,'ChartRing');assert.equal(ring.props.label,'Besoins');assert.equal(ring.props.onCenter,undefined);ring.props.onBack();tree=h.render();assert.equal(first(tree,'BottomSheet'),undefined);assert.equal(first(tree,'ChartRing').props.label,'Reste disponible');
 const other=harness({prefs:{},v,row:{account:{...account,name:'Compte B'},view},balanceType:'ITBD'});first(other.render(),'ChartRing').props.onCenter();assert.ok(text(first(other.render(),'BottomSheet')).includes('Compte B'));
 assert.equal(d.transactions.length,0);
});
