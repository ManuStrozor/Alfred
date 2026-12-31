import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {formatEUR} from '../src/domain/money.ts';
import {frenchDate} from '../src/domain/calendar.ts';
import {budgetMonthLabel} from '../src/data/dailyBudget.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Analyse Prévisionnel renders actual cycle values, chart parity, selected account, expandable independent income/cost and missing dates',()=>{
 const j=read('JalonDeux.tsx'),source=j.slice(j.indexOf('function Outlook'),j.indexOf('function AnalysisCycles'));
 const code=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const state=[];let i=0,tree;
 const React={Fragment:'Fragment',createElement:(type,props,...children)=>({type,props:props??{},children}),useState(initial){const n=i++;if(!(n in state))state[n]=initial;return [state[n],v=>state[n]=typeof v==='function'?v(state[n]):v]},useMemo(fn){return fn()}};
 const names=['List','Text','Link','BottomSheet','View','Radio','Field','Button','ForecastChart','ListRow'];
 const bindings={React,useState:React.useState,useMemo:React.useMemo,formatEUR,frenchDate,budgetMonthLabel,isSavingsAccount:()=>false,s:{},...Object.fromEntries(names.map(n=>[n,n]))};
 const component=new Function(...Object.keys(bindings),code+'\nreturn Outlook;')(...Object.values(bindings));
 const month=(m,from,day,current,a,b)=>({month:m,current,from,day,estimated:!current,rows:[{id:'a',name:'A',available:a,extra:0,income:current?null:200000,planned:current?null:200000-a,missingDates:current?[]:['Assurance sans date']},{id:'b',name:'B',available:b,extra:0,income:current?null:0,planned:current?null:-b,missingDates:[]}],available:a+b});
 const props={data:{accounts:[{id:'a'},{id:'b'}]},saving:false,prefs:{forecastHorizonMonths:3},account:'a',forecast:{projected:[month('2027-01','2026-12-24','2027-01-27',true,48097,30000),month('2027-02','2027-01-28','2027-02-27',false,120000,-10000),month('2027-03','2027-02-28','2027-03-27',false,120000,-10000)],error:''},save:()=>{throw Error('render only')},onPlans(){}};
 const flatten=n=>Array.isArray(n)?n.flatMap(flatten):n&&typeof n==='object'?[n,...flatten(n.children)]:[];
 const render=()=>{i=0;tree=flatten(component(props))},all=type=>tree.filter(n=>n.type===type),text=x=>all('Text').some(n=>n.children.join('').includes(x));
 render();assert.deepEqual(all('ForecastChart')[0].props.values,[48097,120000,120000]);assert.ok(text('Cycle en cours'));assert.ok(text('sans report'));assert.ok(text('Assurance sans date'));
 all('ListRow')[1].props.onPress();render();assert.ok(text('Revenus prévus'));assert.ok(text('Budgets et charges prévus'));assert.ok(text('28/01/2027'));
 props.account='b';render();assert.deepEqual(all('ForecastChart')[0].props.values,[30000,-10000,-10000]);assert.ok(!text('Assurance sans date'));
 assert.match(read('src/design/presentationProjection.ts'),/projected:cycleOutlook\(data,day,count,schedule,projection\)/);
});
