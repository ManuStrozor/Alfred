import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {rhythmLevel,comfortLevel} from '../src/domain/budgetIndicators.ts';
import {accountRhythm,accountComfortThresholds,rhythmRate,saveAccountRhythm} from '../src/data/dailyBudget.ts';
import {formatEUR} from '../src/domain/money.ts';
import {frenchDate} from '../src/domain/calendar.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Budget home real rhythm card opens a concise choice, preserves account/comfort and day/week setting, hides details only',async()=>{
 const source=read('JalonDeux.tsx');
 const code=ts.transpileModule(source.slice(source.indexOf('function DailyBudgetCard'),source.indexOf('type WeatherEditor')),{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS}}).outputText;
 const React={createElement:(type,props,...children)=>({type,props:props??{},children}),Fragment:'Fragment'};
 const messages=[],writes=[],saves=[];
 const env={React,rhythmLevel,comfortLevel,accountRhythm,accountComfortThresholds,rhythmRate,formatEUR,frenchDate,saveAccountRhythm,showAlfredMessage:(...args)=>messages.push(args),View:'View',Text:'Text',Pressable:'Pressable',RhythmGauge:'RhythmGauge',s:{}};
 const card=new Function(...Object.keys(env),code+'\nreturn DailyBudgetCard;')(...Object.values(env));
 const props={row:{account:{id:'b',name:'Compte B'}},data:{salary:{accountId:'a'}},prefs:{},saving:false,v:{weather:{ratio:.85},initialPace:2222,savingsAdjustment:75000,margin:1800,available:18000,days:10},save:async(fn,message)=>{saves.push(message);await fn({loadAll:async()=>({accounts:[{id:'b',currency:'EUR',type:'checking'}]}),getPreferencesJson:async()=>'{}',setPreferencesJson:async json=>writes.push(JSON.parse(json))});return true}};
 const flatten=node=>Array.isArray(node)?node.flatMap(flatten):node&&typeof node==='object'?[node,...flatten(node.children)]:[];
 let tree=flatten(card(props));const gauge=tree.find(n=>n.type==='RhythmGauge');assert.ok(gauge?.props.level);
 tree.find(n=>n.type==='Pressable').props.onPress();const [title,message,choices]=messages[0];
 assert.equal(title,'Rythme budgétaire');assert.match(message,/Compte B\nConfort :/);assert.doesNotMatch(message,/Référence :|Ratio :|Épargne supplémentaire neutralisée|2[\s\u202f]?222|750,00/);
 assert.equal(choices.length,2);assert.equal(choices[0].text,'Jour ✓');assert.equal(choices[1].text,'Semaine');assert.equal(choices[0].selected,true);
 choices[0].onPress();assert.equal(saves.length,0);choices[1].onPress();await new Promise(r=>setImmediate(r));assert.equal(saves.length,1);assert.equal(writes[0].accountRhythms.b,'week');
 props.v={...props.v,margin:-100,weather:{ratio:-.1}};tree=flatten(card(props));tree.find(n=>n.type==='Pressable').props.onPress();assert.match(messages.at(-1)[1],/Le déficit réel reste prioritaire/);
 props.v={...props.v,margin:500,weather:{ratio:null}};tree=flatten(card(props));tree.find(n=>n.type==='Pressable').props.onPress();assert.match(messages.at(-1)[1],/Pas de référence initiale positive/);
 assert.match(source,/entrées confirmées du cycle sur les autres comptes/);
 assert.match(source,/<DailyBudgetCard row=\{row\} \{\.\.\.props\} v=\{v\}/);
});
