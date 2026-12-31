import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as calendar from '../src/design/commitmentCalendar.ts';
import * as dates from '../src/domain/dates.ts';
import * as dateLabels from '../src/design/dateSelectors.ts';
import * as money from '../src/domain/money.ts';
import * as civilCalendar from '../src/domain/calendar.ts';
import * as palette from '../src/design/pocketAppearance.ts';
import * as pagination from '../src/design/carouselGeometry.ts';
import {maskMoneyText} from '../src/design/privacy.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

const pocket=(id,name,amount,firstDue,frequency='monthly',extra={})=>({id,name,color:id==='auto'?'#22d3ee':'#818cf8',budgetFrequency:frequency,budgetCents:amount,commitment:{kind:'other',firstDue,frequency,interval:1,rates:[{from:'2026-12-01',amountCents:amount}],...extra}});
const rows=[{account:{id:'a',name:'Compte A',openingDate:'2026-12-01'},view:{pockets:[pocket('auto','Assurance auto',3589,'2027-01-11'),{id:'undated',name:'Sans date',color:'#94a3b8',budgetFrequency:'monthly',budgetCents:1234},{id:'goal',name:'Épargne',color:'#fff000',budgetFrequency:'goal',targetCents:10000}]}},{account:{id:'b',name:'Compte B',openingDate:'2026-12-01'},view:{pockets:[pocket('internet','Internet',3000,'2027-01-11')]}}];

test('January fixture: Monday-first grid, off-month dates, two real colored dues and exact total, no extra write',()=>{
 const before=structuredClone(rows),grid=calendar.calendarGrid('2027-01'),dues=calendar.calendarDues(rows,'2027-01');
 assert.equal(grid.length,35);assert.deepEqual(grid.slice(0,5).map(x=>[x.date,x.inMonth]),[['2026-12-28',false],['2026-12-29',false],['2026-12-30',false],['2026-12-31',false],['2027-01-01',true]]);
 assert.equal(grid.at(-1).date,'2027-01-31');assert.equal(dues.length,2);assert.equal(calendar.dueTotal(dues),6589);assert.deepEqual(dues.map(x=>[x.date,x.accountId,x.pocket.name]),[['2027-01-11','a','Assurance auto'],['2027-01-11','b','Internet']]);
 assert.equal(calendar.defaultCalendarDate('2027-01','2026-12-31',dues),'2027-01-11');assert.equal(calendar.defaultCalendarDate('2027-01','2027-01-19',dues),'2027-01-19');assert.equal(calendar.defaultCalendarDate('2027-02','2026-12-31',[]),'2027-02-01');
 assert.deepEqual(rows,before);
});

test('Calendar uses anchored month end, leap annual dates, successive tariffs, finite end and known legacy rules only',()=>{
 const rr=[{account:{id:'a',name:'A',openingDate:'2026-12-01'},view:{pockets:[
  pocket('anchor','Ancre',2000,'2027-01-31','monthly',{rates:[{from:'2026-12-01',amountCents:2000},{from:'2027-02-01',amountCents:2999}],endDate:'2027-03-31'}),
  {id:'annual',name:'Annuel',color:'#818cf8',budgetFrequency:'yearly',budgetCents:10000,schedule:{rule:'A02-29',since:'2026-12-01'}},
  {id:'week',name:'Hebdo',color:'#818cf8',budgetFrequency:'weekly',budgetCents:1000,schedule:{rule:'W1',since:'2027-02-08'}},
  {id:'archived',name:'Archivé',color:'#818cf8',budgetFrequency:'monthly',archivedAt:'2026-12-30',budgetCents:10000,commitment:pocket('a','x',10000,'2027-01-31').commitment}
 ]}}];
 assert.deepEqual(calendar.calendarDues(rr,'2027-02').map(x=>[x.pocket.id,x.date,x.amountCents]),[['week','2027-02-15',1000],['week','2027-02-22',1000],['anchor','2027-02-28',2999],['annual','2027-02-28',10000]]);
 assert.ok(calendar.calendarDues(rr,'2027-03').some(x=>x.pocket.id==='anchor'&&x.date==='2027-03-31'));
 assert.ok(!calendar.calendarDues(rr,'2027-04').some(x=>x.pocket.id==='anchor'));
 assert.ok(calendar.calendarDues(rr,'2028-02').some(x=>x.pocket.id==='annual'&&x.date==='2028-02-29'));
 assert.equal(calendar.calendarGrid('2028-02').filter(d=>d.inMonth).length,29);
 const legacy=pocket('legacy','Historique',2500,'2027-02-15','monthly',{since:'2027-02-01',legacy:{budgetFrequency:'weekly',budgetCents:800,schedule:{rule:'W1',since:'2026-12-30'}}});
 const row={...rr[0],view:{pockets:[legacy]}};
 assert.deepEqual(calendar.calendarDues([row],'2027-01').map(x=>x.date),['2027-01-04','2027-01-11','2027-01-18','2027-01-25']);
 assert.deepEqual(calendar.calendarDues([row],'2027-02').map(x=>x.date),['2027-02-15']);
});

function seam(path,bindings){
 const state=[];let i=0,tree;
 const React={Fragment:'Fragment',createElement:(type,props,...children)=>({type,props:props??{},children}),
 useState(initial){const n=i++;if(!(n in state))state[n]=typeof initial==='function'?initial():initial;return [state[n],v=>{state[n]=typeof v==='function'?v(state[n]):v}]},
 useMemo(fn){return fn()},useEffect(){}};
 const mod={exports:{}};
 const code=ts.transpileModule(path,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
 new Function('require','exports','module',code)(id=>id==='react'?React:bindings[id],mod.exports,mod);
 const flatten=n=>Array.isArray(n)?n.flatMap(flatten):n&&typeof n==='object'?[n,...flatten(n.children)]:[];
 return {mod:mod.exports,render(component,props){i=0;tree=component(props);return tree},all:type=>flatten(tree).filter(x=>x.type===type),text:text=>flatten(tree).some(n=>n.type==='Text'&&n.children.join('').includes(text))};
}
test('Real calendar card: date selected, two dots, fixed month controls, day picks and exact pocket edit callback; privacy uses common wrappers',()=>{
 const native={View:'View',Text:'Text',Pressable:'Pressable'};
 const h=seam(read('src/design/CommitmentCalendar.tsx'),{'./components':{Card:'Card',List:'List',ListRow:'ListRow',EmptyState:'EmptyState'},'./nativeTheme':native,'./PocketIcons':{Icon:'Icon'},'./pocketAppearance':palette,'./carouselGeometry':pagination,'./commitmentCalendar':calendar,'./dateSelectors':dateLabels,'../domain/dates':dates,'../domain/money':money,'../domain/calendar':civilCalendar});
 const edits=[],props={rows,day:'2026-12-31',month:'2027-01',onMonth:v=>{props.month=v},onEdit:d=>edits.push(d),saving:false};
 const render=()=>h.render(h.mod.CommitmentCalendar,props),findButton=label=>h.all('Pressable').find(n=>n.props.accessibilityLabel===label);
 render();assert.equal(h.all('Card')[0].props.title,'Échéances');assert.ok(h.text('65,89 €'));assert.equal(h.all('ListRow').length,2);
 const selected=h.all('Pressable').find(n=>n.props.accessibilityState?.selected);assert.match(selected.props.accessibilityLabel,/11 janvier 2027 · 2 échéances/);
 const markers=h.all('View').filter(n=>n.props.style?.width===5);assert.deepEqual(markers.map(n=>n.props.style.backgroundColor),['#22d3ee','#818cf8']);
 assert.equal(h.all('View').filter(n=>n.props.style?.width===pagination.PAGINATION_DOT).length,12);
 const outside=h.all('Pressable').find(n=>n.props.accessibilityLabel?.includes('hors du mois'));assert.ok(outside.props.disabled);
 h.all('ListRow')[1].props.onPress();assert.equal(edits[0].pocket.id,'internet');assert.equal(edits[0].accountId,'b');
 const empty=h.all('Pressable').find(n=>n.props.accessibilityLabel==='mardi 12 janvier 2027');empty.props.onPress();render();assert.equal(h.all('ListRow').length,0);assert.ok(h.text('0,00 €'));
 findButton('Mois suivant').props.onPress();render();assert.equal(props.month,'2027-02');assert.equal(h.all('View').filter(n=>n.props.style?.width===pagination.PAGINATION_DOT).length,12);
 findButton('Mois précédent').props.onPress();render();assert.equal(props.month,'2027-01');assert.ok(h.text('65,89 €'));
 const label=h.all('ListRow')[0].props.accessibilityLabel,masked=maskMoneyText(label);assert.match(masked,/Assurance auto · Compte A · Mensuel/);assert.doesNotMatch(masked,/35,89/);assert.match(read('src/design/CommitmentCalendar.tsx'),/from '\.\/nativeTheme'/);
});

test('Analysis wires calendar and existing pocket editor with per-account data and independent forecast account pagination',()=>{
 const j=read('JalonDeux.tsx'),section=j.slice(j.indexOf('function AnalysisCycles'),j.indexOf('function MonthlyAnalysis'));
 assert.match(section,/setMonth\(value\);setCycleId\(cycles.pages.some\(p=>p.id===value\)\?value:chosenCycle\)/);
 assert.match(section,/setCycleId\(value\);setMonth\(value\)/);
 assert.match(section,/<PocketEditor key=\{row.account.id\+':'\+pocket.id\}/);
 assert.match(section,/row=rows.find\(r=>r.account.id===editor\?\.accountId\)/);
 assert.match(j,/<AnalysisCycles[^>]*rows=\{checkingRows\}/);
 assert.match(j,/<AccountCard title="Prévisionnel[^>]*rows=\{budgetRows\} selected=\{estimateScope\} sync=\{pageSync\}/);
});

test('Actual AnalysisCycles controller synchronizes available months, retains real summary when calendar has no historical peer, opens chosen pocket',()=>{
 const source=read('JalonDeux.tsx'),actual=source.slice(source.indexOf('function AnalysisCycles'),source.indexOf('function CycleSummary'));
 const cycles={accountId:'a',currentId:'2027-01',pages:[{id:'2026-12'},{id:'2027-01'}]};
 const state=[];let i=0,tree;
 const React={Fragment:'Fragment',createElement:(type,props,...children)=>({type,props:props??{},children}),useState(initial){const n=i++;if(!(n in state))state[n]=initial;return [state[n],v=>state[n]=typeof v==='function'?v(state[n]):v]},useMemo(fn){return fn()},useEffect(){}};
 const bindings={React,useMemo:React.useMemo,useState:React.useState,useEffect:React.useEffect,cyclePages:()=>cycles,monthKeyOf:dates.monthKeyOf,CycleSummary:'CycleSummary',CommitmentCalendar:'CommitmentCalendar',PocketEditor:'PocketEditor'};
 const code=ts.transpileModule(actual,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS}}).outputText;
 const component=new Function(...Object.keys(bindings),code+'\nreturn AnalysisCycles;')(...Object.values(bindings));
 const props={data:{},day:'2026-12-31',prefs:{},projection:{},portfolio:{},rows,save:()=>{throw Error('opening calendar never writes')},saving:false};
 const flatten=n=>Array.isArray(n)?n.flatMap(flatten):n&&typeof n==='object'?[n,...flatten(n.children)]:[];
 const render=()=>{i=0;tree=flatten(component(props));},find=type=>tree.find(n=>n.type===type);
 render();assert.equal(find('CommitmentCalendar').props.month,'2027-01');assert.equal(find('CycleSummary').props.selected,'2027-01');
 find('CommitmentCalendar').props.onMonth('2026-12');render();assert.equal(find('CycleSummary').props.selected,'2026-12');
 find('CommitmentCalendar').props.onMonth('2027-02');render();assert.equal(find('CycleSummary').props.selected,'2026-12');
 cycles.pages.push({id:'2027-02'});render();assert.equal(find('CycleSummary').props.selected,'2027-02'); // newly known cycle after refresh
 find('CommitmentCalendar').props.onMonth('2027-03');render();assert.equal(find('CycleSummary').props.selected,'2027-02');
 find('CycleSummary').props.onPick('2027-01');render();assert.equal(find('CommitmentCalendar').props.month,'2027-01');
 find('CommitmentCalendar').props.onEdit(calendar.calendarDues(rows,'2027-01')[1]);render();assert.equal(find('PocketEditor').props.row.account.id,'b');assert.equal(find('PocketEditor').props.pocket.id,'internet');
 find('PocketEditor').props.close();render();assert.equal(find('PocketEditor'),undefined);
});
