import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {suggestedMatches} from '../src/data/operationMatching.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('recurrences are all detected and can be paginated within each account',()=>{
 const accounts=['A','B'].map(id=>({id,currency:'EUR',type:'checking',openingDate:'2026-01-01'}));
 const transactions=accounts.flatMap(a=>Array.from({length:15},(_,i)=>['2026-11-02','2026-12-02'].map(date=>({id:a.id+i+date,source:'bank',status:'booked',accountId:a.id,amountCents:-100,date,label:'Merchant '+i,pocketAssignments:[]}))).flat());
 const suggestions=suggestedMatches({accounts,transactions},[]);
 assert.equal(suggestions.length,30);
 assert.equal(suggestions.filter(x=>x.example.accountId==='A').length,15);
 assert.ok(suggestions.every(x=>x.count===2));
 const screen=read('JalonDeux.tsx'),page=screen.slice(screen.indexOf('function MatchingPage'),screen.indexOf('function OperationRows'));
 assert.match(page,/\{suggestions.length\} récurrence/);
 assert.match(page,/suggestions\.slice\(0,suggestionLimit\)/);
 assert.match(page,/suggestions.length>suggestionLimit&&<Link label="Afficher plus"/);
 assert.match(page,/setSuggestionLimit\(n=>n\+12\)/);
 assert.match(page,/setSuggestionLimit\(12\)\},\[scope\]/);
});

test('Budget and full statement share the same operation bottom panel, no isolated operation route',()=>{
 const source=read('JalonDeux.tsx');
 const rows=source.slice(source.indexOf('function OperationRows'),source.indexOf('function History(props'));
 const history=source.slice(source.indexOf('function History(props'),source.indexOf('function PayPeriod'));
 const home=source.slice(source.indexOf('<AccountCard title="Transactions récentes"'),source.indexOf("{/* Keep the same banking component"));
 assert.doesNotMatch(rows,/<SwipeRow/);assert.match(rows,/onPress=\{\(\)=>setEditing\(t.id\)\}/);
 assert.match(source,/markCustomMovement\(tx.id,!ignored\)/);
 assert.match(rows,/<HistoryRow/);assert.match(source,/<SalaryCredit tx=\{tx\}/);
 assert.match(source,/canEdit=!ignored&&\(tx.status==='booked'\|\|!!pending\)/);assert.match(source,/canIgnore=isBankMovementCandidate\(data,tx,!!pending\)/);
 assert.match(history,/<OperationRows key=\{actionsEpoch\}/);
 assert.match(history,/pendingRows=\{pendingInScope\}/);
 assert.match(history,/<SearchFilterBar/);assert.match(read('src/design/components.tsx'),/label="Rechercher"/);assert.match(read('src/design/components.tsx'),/label="Filtres"/);
 assert.match(home,/<OperationRows rows=\{visibleBudgetRows\}[^\n]*txs=/);
 assert.match(home,/txs=\{txs.slice\(0,prefs.transLimit\?\?5\)\}/);
 assert.match(home,/<Link label="Tout afficher" run=\{\(\)=>navigate\('operations',id\)\}/);
 assert.doesNotMatch(source,/Tout le relevé|Opération sélectionnée|initialTx|setFocused/);
});

test('Analyse keeps projection and the plans link; Budget removes redundant sync link, native and accessibility pull remain',()=>{
 const source=read('JalonDeux.tsx');
 const outlook=source.slice(source.indexOf('function Outlook'),source.indexOf('function DisplaySettings'));
 assert.match(source,/forecastPresentation\(data,day/);assert.match(read('src/design/presentationProjection.ts'),/cycleOutlook\(data,day/);assert.match(outlook,/forecast.projected.map/);assert.doesNotMatch(outlook,/Gérer les revenus et dépenses prévus/);assert.match(read('src/design/CommitmentCalendar.tsx'),/<Card title="Échéances">\s*<Button label="Gérer les revenus et dépenses prévus"/);
 assert.doesNotMatch(outlook,/Hypothèses|setHelp/);
 const card=source.slice(source.indexOf('function BudgetDonut(props'),source.indexOf('function DailyBudgetCard'));
 assert.doesNotMatch(card,/label="Synchroniser"|refresh\(true\)/);
 assert.match(source,/onAlfredPull=\{e=>\{if\(e.nativeEvent.phase==='release'&&e.nativeEvent.armed\)/);
 assert.match(source,/accessibilityActions=\{\[\{name:"refresh"/);
});
