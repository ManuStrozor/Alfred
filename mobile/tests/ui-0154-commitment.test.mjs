import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as commitments from '../src/data/commitments.ts';
import * as reservation from '../src/data/reservation.ts';
import * as calendar from '../src/domain/calendar.ts';
import * as dates from '../src/domain/dates.ts';
import * as money from '../src/domain/money.ts';
import * as envelopes from '../src/data/envelopes.ts';
import * as provisions from '../src/data/provisions.ts';
import * as daily from '../src/data/dailyBudget.ts';
import * as appearance from '../src/design/pocketAppearance.ts';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
function seam(path,deps,source,bindings={}){
 const state=[];let i=0,tree;
 const React={Fragment:'Fragment',createElement:(type,props,...children)=>({type,props:props??{},children}),
 useState(initial){const n=i++;if(!(n in state))state[n]=typeof initial==='function'?initial():initial;return [state[n],v=>{state[n]=typeof v==='function'?v(state[n]):v}]},
 useRef(initial){const n=i++;return state[n]??(state[n]={current:initial})},useMemo:fn=>fn()};
 const module={exports:{}};
 const code=ts.transpileModule(source??read(path),{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
 new Function('require','exports','module',...Object.keys(bindings),code)(id=>id==='react'?React:deps[id],module.exports,module,...Object.values(bindings));
 function flatten(n){if(Array.isArray(n))return n.flatMap(flatten);if(!n||typeof n!=='object')return [];return [n,...flatten(n.children)];}
 return {mod:module.exports,render(component,props){i=0;tree=component(props);return tree},all:type=>flatten(tree).filter(x=>x.type===type),find:(type,label)=>flatten(tree).find(n=>n.type===type&&(label===undefined||n.props.label===label||n.props.title===label)),text:text=>flatten(tree).some(n=>n.type==='Text'&&n.children.join('').includes(text))};
}
const designDeps={'../data/commitments':commitments,'../data/reservation':reservation,'../domain/calendar':calendar,'../domain/dates':dates,'../domain/money':money,'./AlertPanel':{BottomSheet:'BottomSheet'},'./DateSelector':{DateSelector:'DateSelector'},'./Selectors':{Selector:'Selector'},'./components':Object.fromEntries(['Button','ListRow','Field','Link'].map(k=>[k,k])),'./nativeTheme':{Text:'Text',View:'View'}};
const day='2027-01-03';
const current={kind:'subscription',firstDue:'2026-12-10',frequency:'monthly',interval:1,rates:[{from:'2026-12-01',amountCents:1899},{from:'2027-02-01',amountCents:2299}]};
function editor(value,original=value){
 const h=seam('src/design/CommitmentEditor.tsx',designDeps),applied=[];let closed=0;
 const props={value,original,budget:'18,99',frequency:'monthly',day,saving:false,close:()=>closed++,apply:x=>applied.push(x)};
 const render=()=>h.render(h.mod.CommitmentEditor,props);
 const run=(type,label,value,index=0)=>{const nodes=h.all(type).filter(n=>n.props.label===label),n=nodes[index];assert.ok(n,label);assert.ok(!n.props.disabled,label);if(n.props.set)n.props.set(value);else(n.props.onPress??n.props.run)();render()};
 render();return {...h,props,applied,render,run,closed:()=>closed};
}
const applyLabel='Appliquer aux paramètres de la pochette';
test('new nested commitment sheet uses real date/rate helpers, zero tarif, validates duplicates, and commits draft only on apply',()=>{
 const h=editor(undefined);
 assert.ok(h.find('BottomSheet','Échéances et tarifs'));assert.equal(h.applied.length,0);
 h.run('Field','Tarif par prélèvement (€)','0,00');
 h.run('Button','＋ Ajouter un tarif futur');assert.equal(h.all('DateSelector').filter(n=>n.props.label==='Date d’effet').length,2);
 h.run('DateSelector','Date d’effet',day,1);assert.equal(h.find('Button',applyLabel).props.disabled,true);
 h.run('DateSelector','Date d’effet','2027-02-01',1);h.run('Field','Tarif par prélèvement (€)','22,99',1);
 h.run('DateSelector','Première échéance','2027-01-15');h.run('DateSelector','Date de fin (facultative, incluse)','2027-12-15');
 assert.ok(h.text('Prochaine échéance'));assert.ok(h.text('Prochain tarif'));assert.equal(h.find('Button',applyLabel).props.disabled,false);
 assert.equal(h.applied.length,0);h.run('Button',applyLabel);
 assert.equal(h.applied.length,1);assert.deepEqual(h.applied[0].rates,[{from:day,amountCents:0},{from:'2027-02-01',amountCents:2299}]);
 assert.equal(h.applied[0].endDate,'2027-12-15');commitments.validateCommitment(h.applied[0]);
});
test('existing effective dates and tariffs are read-only, future tariff edit/removal preserves historical data',()=>{
 const h=editor(current);
 assert.equal(h.find('DateSelector','Première échéance'),undefined);assert.equal(h.find('Selector','Fréquence des prélèvements'),undefined);
 assert.ok(h.text('Tarif déjà effectif'));assert.equal(h.all('DateSelector').filter(n=>n.props.label==='Date d’effet').length,1);
 assert.equal(h.find('Button','Retirer les échéances et tarifs'),undefined);
 h.run('Field','Tarif par prélèvement (€)','24,99');h.run('Button',applyLabel);
 assert.deepEqual(h.applied[0].rates,[current.rates[0],{from:'2027-02-01',amountCents:2499}]);
 h.run('Link','Retirer ce tarif');h.run('Button',applyLabel);
 assert.deepEqual(h.applied[1].rates,[current.rates[0]]);
});
test('cancel and optional schedule row leave parent state unchanged; early removal requires explicit draft action',()=>{
 const future={...current,firstDue:'2027-02-10',rates:[{from:day,amountCents:100}]};
 const h=editor(future);h.find('BottomSheet').props.close();assert.equal(h.closed(),1);assert.equal(h.applied.length,0);
 h.run('Button','Retirer les échéances et tarifs');assert.deepEqual(h.applied,[null]);
 const row=seam('src/design/CommitmentEditor.tsx',designDeps);
 const updates=[],props={value:undefined,budget:'',frequency:'monthly',day,saving:false,set:v=>updates.push(v)};
 const render=()=>row.render(row.mod.CommitmentSettings,props);render();
 row.all('ListRow')[0].props.onPress();render();const pane=row.all(row.mod.CommitmentEditor)[0];assert.ok(pane);
 pane.props.close();render();assert.equal(row.all(row.mod.CommitmentEditor).length,0);assert.equal(updates.length,0);
});
test('Android entry wires exclusive optional commitment settings to atomic pocket save, goals retain existing UI, and abacus uses shared icon',()=>{
 const j=read('JalonDeux.tsx'),p=j.slice(j.indexOf('function PocketForm'),j.indexOf('function GoalForm')),g=j.slice(j.indexOf('function GoalForm'),j.indexOf('function RulePicker'));
 assert.match(p,/<CommitmentSettings value=\{commitment\}/);assert.match(p,/form=useMemo<EnvelopeForm\|null>\(\(\)=>[^\n]*commitment:contractChanged\?commitment:undefined/);assert.match(p,/saveEnvelope\(r,row.account.id,form,/);
 assert.doesNotMatch(g,/CommitmentSettings|commitmentRate/);assert.match(p,/<InlineAmount label=\{frequency==='yearly'\?'Objectif annuel':'Réservé'\}/);
 assert.match(j,/\['estimate','Estimer','abacus'\]/);assert.doesNotMatch(j,/<NavIcon id="estimate"|id==='estimate'\?<.*Rect/);
 const h=seam('src/design/PocketIcons.tsx',{'react-native-svg':{__esModule:true,default:'Svg',Path:'Path',Rect:'Rect',Line:'Line',Circle:'Circle'}});
 h.render(h.mod.Icon,{name:'abacus'});assert.equal(h.all('Svg')[0].props.width,22);assert.equal(h.all('Circle').length,6);assert.ok(h.all('Circle').every(c=>c.props.fill==='#a5b4fc'));
 h.render(h.mod.Icon,{name:'wallet'});assert.equal(h.all('Svg')[0].props.width,22);
});

test('real PocketForm entry saves a commitment once via saveEnvelope into memory, no bank movement; regular budget still editable',async()=>{
 const r=new MemoryAlfredRepository(),accountId=await reservation.createTestAccount(r,'Fixture',100000,day);let data=await r.loadAll();let saves=0,closes=0;
 const source=read('JalonDeux.tsx'),form=source.slice(source.indexOf('function PocketForm'),source.indexOf('function GoalForm'));
 const bindings={...envelopes,...provisions,...calendar,...daily,...appearance,...money,...reservation,...commitments,newId:()=> 'fixture-pocket',euroInput:n=>(n/100).toFixed(2),s:{},View:'View',Text:'Text',InlineAmount:'InlineAmount',PocketDetails:'PocketDetails',Progress:'Progress',PocketSummaryLine:'PocketSummaryLine',PocketImpactPreview:'PocketImpactPreview',useMemo:fn=>fn(),Appearance:'Appearance',RulePicker:'RulePicker',Selector:'Selector',DateSelector:'DateSelector',CommitmentSettings:'CommitmentSettings',Field:'Field',Button:'Button'};
 const h=seam('JalonDeux.tsx',{},'import React,{useState,useRef} from "react"; export '+form,bindings);
 const props={row:reservation.euroPortfolio(data,day).rows[0],data,day,saving:false,prefs:{},name:'Abonnement fixture',close:()=>closes++,save:async(fn)=>{saves++;await fn(r);return true}};
 const render=()=>h.render(h.mod.PocketForm,props);render();assert.ok(h.find('InlineAmount','Réservé'));assert.ok(h.find('Selector','Fréquence du budget'));
 const draft={kind:'other',firstDue:'2027-01-15',frequency:'monthly',interval:1,rates:[{from:day,amountCents:1899},{from:'2027-02-01',amountCents:2299}]};
 h.all('CommitmentSettings')[0].props.set(draft);render();assert.equal(h.find('InlineAmount','Réservé'),undefined);assert.equal(h.find('Selector','Fréquence du budget'),undefined);assert.equal(saves,0);
 await h.find('Button','Enregistrer la pochette').props.onPress();assert.equal(saves,1);assert.equal(closes,1);const after=await r.loadAll();assert.equal(after.pockets[0].commitment.frequency,'monthly');assert.deepEqual(after.pockets[0].commitment.rates,draft.rates);assert.deepEqual(after.transactions,data.transactions);
});

test('Android shares the configured pay horizon and warns on ambiguous settlement instead of silently consuming reserve',()=>{
 const j=read('JalonDeux.tsx');assert.match(j,/createBudgetProjection\(data,day,\{excludeUnavailable:true,schedule:prefs.paydaySchedule\}\)/);
 const details=j.slice(j.indexOf('function PocketDetails'),j.indexOf('function PocketEditor'));assert.match(details,/commitmentSettlementReview\(data,p,day,projection\)/);assert.match(details,/La réserve est conservée/);assert.match(details,/protectedFuture\(data,p,day,projection\)/);
 assert.match(j,/createBudgetProjection\(after,day,\{schedule:prefs.paydaySchedule,excludeUnavailable:true\}\)/);
});
