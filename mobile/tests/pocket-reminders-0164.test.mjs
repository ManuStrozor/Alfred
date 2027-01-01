import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reminderPlan,reminderRows,reminderTargetExists,reminderLead,DEFAULT_REMINDER_LEAD} from '../src/design/pocketReminders.ts';
import {calendarDues} from '../src/design/commitmentCalendar.ts';
import {emptyData} from '../src/data/repositories.ts';
import {budgetPrefs} from '../src/data/dailyBudget.ts';
import {LocalBudgetLifecycle} from '../src/data/localRefresh.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const account=(id,fields={})=>({id,name:'Compte '+id,type:'checking',currency:'EUR',openingBalanceCents:10000,openingDate:'2026-01-01',savingsRules:[],...fields});
const pocket=(id,fields={})=>({id,name:id,accountId:'a',color:'#abcdef',budgetFrequency:'monthly',budgetCents:3000,...fields});
const contract=(firstDue,frequency='monthly',endDate)=>({kind:'subscription',firstDue,frequency,interval:1,endDate,rates:[{from:firstDue,amountCents:3000}]});
function fixture(){return {day:'2027-01-29',prefs:{...budgetPrefs(null),hiddenAccountIds:['hidden']},data:{...emptyData(),accounts:[account('a',{pinned:true}),account('b'),account('hidden'),account('archived',{archivedAt:'2027-01-10'}),account('book',{type:'bank_savings'}),account('usd',{currency:'USD'}),account('future',{openingDate:'2027-02-01'})],pockets:[
 pocket('monthly',{name:'Internet 30 €',commitment:contract('2027-01-31','monthly','2027-03-31')}),
 pocket('weekly',{budgetFrequency:'weekly',schedule:{rule:'W1',since:'2027-01-01'}}),
 pocket('leap',{accountId:'b',budgetFrequency:'yearly',schedule:{rule:'A02-29',since:'2026-12-01'}}),
 pocket('legacy',{accountId:undefined,budgetFrequency:'yearly',schedule:{rule:'A03-01',since:'2026-01-01'}}),
 pocket('undated'),pocket('goal',{budgetFrequency:'goal'}),
 pocket('deleted',{archivedAt:'2027-01-01',commitment:contract('2027-01-31')}),
 ...['hidden','archived','book','usd','future'].map(id=>pocket(id,{accountId:id,commitment:contract('2027-01-31')}))
 ],recurring:[{id:'forecast-only',kind:'expense',accountId:'a',label:'Prévision',amountCents:100,startDate:'2027-02-01',frequency:'monthly'}]}}}

test('reminders: matches only configured dates from canonical calendar; clamps leap date, honors commitment end and no forecast',()=>{
 const s=fixture(),rows=reminderRows(s),events=reminderPlan(s).events;
 assert.deepEqual(rows.map(x=>x.account.id),['a','b']);
 const jan=calendarDues(rows,'2027-01').filter(d=>d.date>=s.day).map(d=>[d.accountId,d.pocket.id,d.date]);
 assert.deepEqual(events.filter(e=>e.date.startsWith('2027-01')).map(e=>[e.accountId,e.pocketId,e.date]),jan);
 assert.deepEqual(events.filter(e=>e.pocketId==='monthly').map(e=>e.date),['2027-01-31','2027-02-28','2027-03-31']);
 assert.deepEqual(events.filter(e=>e.pocketId==='leap').map(e=>e.date),['2027-02-28']);
 assert.equal(events.find(e=>e.pocketId==='legacy').accountId,'a');
 assert.equal(events.find(e=>e.pocketId==='weekly').date,'2027-02-01');
 assert.ok(events.every(e=>['monthly','weekly','leap','legacy'].includes(e.pocketId)));
 assert.ok(events.every((e,i)=>i===0||e.date>=events[i-1].date));
 assert.ok(events.every(e=>Object.keys(e).sort().join(',')==='accountId,date,name,pocketId'));
 assert.ok(events.find(e=>e.pocketId==='monthly').name.includes('••• €'));
 assert.doesNotMatch(JSON.stringify(events),/amountCents|10000|forecast-only|Internet 30/);
 assert.equal(events.length,new Set(events.map(e=>JSON.stringify([e.accountId,e.pocketId,e.date]))).size);
 assert.deepEqual([[1,true],[3,true],[7,true],[0,false],[2,false],['3',false]].map(([x])=>[x,reminderLead(x)]),[[1,true],[3,true],[7,true],[0,false],[2,false],['3',false]]);
 assert.equal(DEFAULT_REMINDER_LEAD,3);
});
test('reminders: archive, schedule change and account hiding replace old plan, deep links fail for missing or hidden pockets',()=>{
 const s=fixture();assert.ok(reminderTargetExists(s,{accountId:'a',pocketId:'monthly'}));
 assert.ok(!reminderTargetExists(s,{accountId:'hidden',pocketId:'hidden'}));
 const before=reminderPlan(s).events;
 s.data.pockets=s.data.pockets.map(p=>p.id==='monthly'?{...p,commitment:contract('2027-02-15','monthly','2027-03-15')}:p.id==='weekly'?{...p,archivedAt:s.day}:p);
 const after=reminderPlan(s).events;
 assert.ok(before.some(e=>e.date==='2027-01-31'&&e.pocketId==='monthly'));
 assert.deepEqual(after.filter(e=>e.pocketId==='monthly').map(e=>e.date),['2027-02-15','2027-03-15']);
 assert.ok(!after.some(e=>e.pocketId==='weekly'));
 assert.ok(!reminderTargetExists(s,{accountId:'a',pocketId:'weekly'}));
 s.prefs.hiddenAccountIds=['a','hidden'];assert.deepEqual(reminderPlan(s).events.map(e=>e.pocketId),['leap']);
});
test('native reminder contracts: private opt-in, durable sent key, scoped cancellation, generic lockscreen, app-only cache and route',()=>{
 const native=read('native/reminders/PocketReminderScheduler.java'),clock=read('native/reminders/DueReminderClock.java'),manifest=read('plugins/withAlfredReminders.js'),receiver=read('native/reminders/PocketReminderReceiver.java'),bridge=read('src/design/ReminderBridge.ts'),ui=read('JalonDeux.tsx');
 assert.match(native,/getBoolean\("enabled",false\)/);assert.match(native,/getInt\("lead",3\)/);
 assert.match(native,/setAndAllowWhileIdle/);assert.doesNotMatch(manifest,/SCHEDULE_EXACT_ALARM|USE_EXACT_ALARM|BIND_NOTIFICATION_LISTENER_SERVICE/);
 assert.match(manifest,/POST_NOTIFICATIONS/);assert.match(manifest,/RECEIVE_BOOT_COMPLETED/);assert.match(manifest,/android:exported':'false'/);
 assert.match(receiver,/ACTION_BOOT_COMPLETED/);assert.match(receiver,/ACTION_MY_PACKAGE_REPLACED/);assert.match(receiver,/ACTION_TIME_CHANGED/);assert.match(receiver,/ACTION_TIMEZONE_CHANGED/);
 assert.match(native,/sent\.has\(token\)/);assert.ok(native.indexOf('sent.put(token,date)')<native.indexOf('post(c,e,now)'));
 assert.match(native,/putString\("sent",sent\.toString\(\)\)\.commit\(\)/);
 assert.match(native,/TAG_PREFIX\+token/);assert.match(native,/setOnlyAlertOnce\(true\)/);assert.match(native,/setPublicVersion\(publicVersion\)/);assert.match(native,/setContentTitle\("Alfred"\)\.setContentText\("Une échéance de pochette approche\."\)/);
 assert.match(native,/if\(clearShown\)cancelShown\(c,null\)/);assert.match(native,/cancelShown\(c,keep\)/);assert.match(native,/if\(!enabled\)\{cancelAlarm\(c\);cancelShown\(c,null\)/);
 assert.match(native,/DueReminderClock\.occurrenceToken\(e\.getString\("accountId"\),e\.getString\("pocketId"\),e\.getString\("date"\)\)/);assert.match(clock,/MessageDigest\.getInstance\("SHA-256"\)/);
 assert.doesNotMatch(native,/https?:\/\/|getDatabase|SQLiteDatabase|android\.util\.Log/);assert.match(bridge,/PermissionsAndroid\.request/);assert.match(bridge,/snapshot\.day!==parisBudgetDay\(\)/);
 assert.match(ui,/lane\.mutate\(async r=>\{[\s\S]*?await invalidatePocketReminders\(false\)[\s\S]*?await fn\(r\)/);assert.match(ui,/publishPocketReminders\(s\)/);assert.match(ui,/reminderTargetExists\(snapshot,reminderRoute\)/);assert.match(ui,/section:'pockets',scope:reminderRoute\.accountId/);
});

import ts from 'typescript';
function load(path,deps){
 const code=ts.transpileModule(read(path),{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
 const module={exports:{}};new Function('require','exports','module',code)(id=>{assert.ok(id in deps,id);return deps[id];},module.exports,module);return module.exports;
}
function seam(){
 const state=[],effects=[];let i=0,tree;
 const React={Fragment:'Fragment',createElement:(type,props,...children)=>({type,props:props??{},children}),useState(initial){const n=i++;if(!(n in state))state[n]=initial;return [state[n],v=>state[n]=typeof v==='function'?v(state[n]):v];},useRef(initial){const n=i++;return state[n]??(state[n]={current:initial});},useEffect(fn,deps){const n=i++,last=state[n];if(!last||deps.some((v,j)=>v!==last[j])){state[n]=deps;effects.push(fn);}}};
 const render=(component,props)=>{i=0;tree=component(props);while(effects.length)effects.shift()();};
 const flatten=n=>Array.isArray(n)?n.flatMap(flatten):n&&typeof n==='object'?[n,...flatten(n.children)]:[];
 return {React,render,find:(type,label)=>flatten(tree).find(n=>n.type===type&&(label===undefined||n.props.label===label)),all:type=>flatten(tree).filter(x=>x.type===type),hasText:fragment=>flatten(tree).some(n=>n.type==='Text'&&n.children.join('').includes(fragment))};
}
test('Reminder settings UI: opens isolated panel, opt-in and cancel, denial never enables, successful choice and disable persist without permission request',async()=>{
 const h=seam(),calls=[];let status={enabled:false,allowed:false,lead:3,healthy:true},granted=false;
 const mod=load('src/design/ReminderSettingsPanel.tsx',{react:h.React,'react-native':{AppState:{addEventListener:()=>({remove(){}})},Linking:{openSettings:async()=>{}}},'./components':Object.fromEntries(['Card','List','ListRow','Button','Radio','Toggle'].map(k=>[k,k])),'./nativeTheme':{Text:'Text',View:'View'},'./AlertPanel':{BottomSheet:'BottomSheet'},'./ReminderBridge':{remindersAvailable:true,reminderState:async()=>status,requestReminderPermission:async()=>{calls.push('permission');return granted}},'./pocketReminders':{REMINDER_LEADS:[1,3,7]}});
 const props={snapshot:fixture(),saving:false,configure:async(enabled,lead)=>{calls.push([enabled,lead]);status={enabled,allowed:granted,lead,healthy:true};return status;}};
 const render=()=>h.render(mod.ReminderSettingsPanel,props),flush=async()=>{await new Promise(r=>setImmediate(r));render();await new Promise(r=>setImmediate(r));render();};
 const press=async(type,label)=>{const entry=h.find(type,label);assert.ok(entry,label);assert.ok(!entry.props.disabled,label);(entry.props.onPress??entry.props.run)();await flush();};
 render();await flush();assert.ok(h.hasText('Désactivés'));await press('ListRow');assert.equal(h.find('BottomSheet').props.title,'Échéances des pochettes');assert.equal(h.find('Toggle').props.selected,false);
 await press('Toggle');assert.equal(h.find('Radio','3 jours').props.selected,true);h.find('BottomSheet').props.close();render();assert.equal(calls.length,0);
 await press('ListRow');await press('Toggle');await press('Radio','7 jours');await press('Button','Appliquer');assert.ok(h.hasText('refusées'));assert.deepEqual(calls,['permission']);
 granted=true;await press('Button','Appliquer');assert.equal(h.find('BottomSheet'),undefined);assert.ok(h.hasText('7 j avant'));assert.deepEqual(calls,['permission','permission',[true,7]]);
 await press('ListRow');await press('Toggle');await press('Button','Appliquer');assert.ok(h.hasText('Désactivés'));assert.deepEqual(calls.at(-1),[false,7]);assert.equal(calls.filter(x=>x==='permission').length,2);
});
test('bridge: omitted permission stays disabled, publication and mutation pause serialized, opaque deep links only',async()=>{
 const calls=[];let allowed=false,enabled=false,lead=3;let release;
 const native={state:async()=>({enabled,allowed,lead,healthy:true}),configure:async(on,n,raw)=>{calls.push(['configure',on,n,JSON.parse(raw).events.length]);enabled=on;lead=n;return {enabled,allowed,lead,healthy:true}},publish:async(raw)=>{calls.push(['publish',JSON.parse(raw).events.length]);if(release===undefined)await new Promise(r=>{release=r});return true;},invalidate:async(clear)=>{calls.push(['invalidate',clear]);return true},target:async(token)=>{calls.push(['target',token]);return {accountId:'a',pocketId:'monthly'}}};
 const fixtureDay=fixture().day;
 const mod=load('src/design/ReminderBridge.ts',{'react-native':{Platform:{OS:'android',Version:33},NativeModules:{AlfredPocketReminders:native},PermissionsAndroid:{PERMISSIONS:{POST_NOTIFICATIONS:'notifications'},RESULTS:{GRANTED:'granted'},check:async()=>allowed,request:async()=>{calls.push('permission');return allowed?'granted':'denied'}}},'../data/localRefresh':{parisBudgetDay:()=>fixtureDay},'./pocketReminders':{DEFAULT_REMINDER_LEAD,reminderLead,reminderPlan,isReminderTarget:x=>x&&typeof x.accountId==='string'&&typeof x.pocketId==='string'}});
 assert.equal(await mod.requestReminderPermission(),false);assert.equal(await mod.publishPocketReminders(fixture()),true);assert.deepEqual(calls,['permission']);
 allowed=true;assert.ok(await mod.requestReminderPermission());await mod.configureReminders(true,7,fixture());
 const first=mod.publishPocketReminders(fixture()),paused=mod.invalidatePocketReminders(false);await new Promise(r=>setImmediate(r));assert.equal(calls.at(-1)[0],'publish');release();await first;await paused;assert.deepEqual(calls.at(-1),['invalidate',false]);
 // Two saveLocal actions can overlap (manual + bank). Publication A must
 // complete before suspension B, not reactivate alarms during mutation B.
 const snap=fixture(),repo={refreshCalendar:async()=>{},loadAll:async()=>snap.data,getPreferencesJson:async()=>JSON.stringify(snap.prefs)};
 const publications=[];const lane=new LocalBudgetLifecycle(repo,()=>snap.day,s=>{publications.push(mod.publishPocketReminders(s));});
 const before=calls.length;const firstWrite=lane.mutate(async()=>{await mod.invalidatePocketReminders(false);calls.push(['write-A']);},snap.day);
 const secondWrite=lane.mutate(async()=>{await mod.invalidatePocketReminders(false);calls.push(['write-B']);});
 assert.ok((await firstWrite).applied);assert.ok((await secondWrite).applied);await Promise.all(publications);
 assert.deepEqual(calls.slice(before).map(x=>x[0]),['invalidate','write-A','publish','invalidate','write-B','publish']);
 await mod.configureReminders(false,7,null);assert.deepEqual(calls.at(-1),['configure',false,7,0]);
 assert.equal(await mod.readReminderTarget('alfred-prive://reminder/pocket/../../x'),null);assert.equal(await mod.readReminderTarget('alfred-prive://reminder/pocket/'+('a'.repeat(64))+'?x=1'),null);
 assert.deepEqual(await mod.readReminderTarget('alfred-prive://reminder/pocket/'+('b'.repeat(64))),{accountId:'a',pocketId:'monthly'});
});
