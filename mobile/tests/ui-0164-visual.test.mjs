import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {budgetRules} from '../src/data/dailyBudget.ts';
import {formatEUR} from '../src/domain/money.ts';
import {frenchDate,weekNames} from '../src/domain/calendar.ts';
import {addMonths} from '../src/domain/dates.ts';
import * as privacy from '../src/design/privacy.ts';
import * as appearance from '../src/design/pocketAppearance.ts';
import * as dates from '../src/design/dateSelectors.ts';
import * as carousel from '../src/design/carouselGeometry.ts';
import {donutColors} from '../src/design/donutPalette.ts';
import {stableUi} from '../src/design/uiProfile.ts';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const element=(type,props,...children)=>({type,props:props??{},children});
const visit=n=>Array.isArray(n)?n.flatMap(visit):n&&typeof n==='object'?[n,...visit(n.children)]:[];
const all=(n,t)=>visit(n).filter(x=>x.type===t),first=(n,t)=>all(n,t)[0];
const text=n=>Array.isArray(n)?n.map(text).join(''):n&&typeof n==='object'?text(n.children):typeof n==='string'||typeof n==='number'?String(n):'';
const styleFlatten=s=>!s||typeof s!=='object'?undefined:Array.isArray(s)?Object.assign({},...s.map(styleFlatten)):s;
function seam(){
 const slots=[];let i=0,after=[];
 const React={createElement:element,Fragment:'Fragment',useMemo:f=>f(),
  useRef(initial){const n=i++;return slots[n]??(slots[n]={current:initial})},
  useState(initial){const n=i++;if(!(n in slots))slots[n]=typeof initial==='function'?initial():initial;return [slots[n],v=>{slots[n]=typeof v==='function'?v(slots[n]):v}]},
  useEffect:effect,useLayoutEffect:effect};
 function effect(fn,deps){const n=i++,prior=slots[n];if(!prior||deps.length!==prior.deps.length||deps.some((v,i)=>!Object.is(v,prior.deps[i]))){after.push(()=>{prior?.cleanup?.();slots[n]={deps,cleanup:fn()}})}}
 return {React,render(fn,props){i=0;after=[];const tree=fn(props);for(const commit of after)commit();return tree;},unmount(){for(const x of slots)x?.cleanup?.()}};
}
function load(source,deps,bindings={}){
 const code=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,module={exports:{}};
 new Function('require','exports','module',...Object.keys(bindings),code)(id=>{assert.ok(id in deps,id);return deps[id]},module.exports,module,...Object.values(bindings));
 return module.exports;
}
const commonTheme={View:'View',Text:'Text',Pressable:'Pressable',TextInput:'TextInput'};
const components={Button:'Button',Card:'Card',List:'List',ListRow:'ListRow',EmptyState:'EmptyState'};

test('calendar header and all item amounts inherit the common Alfred text palette in both themes; markers retain their identity',()=>{
 const day='2027-01-01',base={date:day,accountName:'Compte',accountId:'test',amountCents:52000};
 const dues=[{...base,id:'p',kind:'pocket',pocket:{id:'test-pocket',name:'Pochette',color:'#34d399'},frequency:'monthly'},{...base,id:'i',kind:'forecast',plan:{kind:'income',label:'Revenu'},settled:false,amountCents:10000},{...base,id:'e',kind:'forecast',plan:{kind:'expense',label:'Dépense'},settled:false,amountCents:-20000}];
 for(const light of [false,true]){
  const h=seam(),calendar=load(read('src/design/CommitmentCalendar.tsx'),{react:h.React,'./components':components,'./nativeTheme':{...commonTheme,usePresentation:()=>({light})},'./PocketIcons':{Icon:'Icon'},'./pocketAppearance':appearance,'./carouselGeometry':carousel,'./commitmentCalendar':{calendarEntries:()=>dues,calendarGrid:()=>[],defaultCalendarDate:()=>day,calendarNetTotal:()=>-62000,duesByDate:()=>new Map([[day,dues]]),validCalendarMonth:()=>true},'./dateSelectors':dates,'../domain/dates':{addMonths},'../domain/money':{formatEUR},'../domain/calendar':{weekNames}});
  const tree=h.render(calendar.CommitmentCalendar,{rows:[],forecastRows:[],data:{},day,month:'2027-01',onMonth(){},onEdit(){},onPlans(){}});
  const rn={Text:'NativeText',View:'NativeView',TextInput:'NativeInput',Pressable:'NativePressable',StyleSheet:{flatten:styleFlatten}};
  const nativeTheme=load(read('src/design/nativeTheme.tsx'),{react:{...h.React,createContext:()=>({Provider:'Provider'}),useContext:()=>({light,hideAmounts:false})},'react-native':rn,'./KeyboardScroll':{InputFocusContext:{}},'./privacy':privacy});
  const rows=all(tree,'ListRow');assert.equal(rows.length,3);
  const colors=rows.map((row,i)=>{const amount=all(row,'Text').find(x=>text(x)===formatEUR(Math.abs(dues[i].amountCents)));assert.ok(amount);return nativeTheme.Text({...amount.props,children:text(amount)}).props.style.color;});
  assert.deepEqual(colors,Array(3).fill(light?'#0f172a':'#ebebf4'));
  const net=all(tree,'Text').find(x=>text(x)==='−620,00 €');assert.ok(net);assert.equal(nativeTheme.Text({...net.props,children:text(net)}).props.style.color,light?'#0f172a':'#ebebf4');
 }
});

function donut(seamInstance){
 const j=read('JalonDeux.tsx'),source=j.slice(j.indexOf('type DrillNode='),j.indexOf('function BudgetDonut(props'));
 const {React}=seamInstance;
 return load('import React,{useState} from "react";'+source+'\nexport {BudgetDonutPage};',{react:React},{...commonTheme,...components,ChartRing:'ChartRing',RingLegendTransition:'RingLegendTransition',BottomSheet:'BottomSheet',donutColors,budgetRules,stableUi,pocketPalette:appearance.pocketPalette,validColor:appearance.validColor,formatEUR,frenchDate,s:{}}).BudgetDonutPage;
}
const v={total:200000,remaining:50000,uncategorized:0,from:'2027-01-01',slices:[{label:'Besoins',amount:90000,percent:45,reserved:60000,spent:30000},{label:'Envies',amount:20000,percent:10,reserved:0,spent:20000},{label:'Épargne',amount:40000,percent:20,reserved:40000,spent:0},{label:'Dette',amount:0,percent:0,reserved:0,spent:0},{label:'Reste',amount:50000,percent:25,reserved:0,spent:0}],ruleDetails:{Besoins:[{id:'pocket:rent',label:'Loyer',amount:60000,kind:'pocket',parts:[]},{id:'category:food',label:'Repas',amount:30000,kind:'category',parts:[]}]}};
test('real donut first level keeps amounts and cycle %; drill-in retains the root reference and reserve detail',()=>{
 const h=seam(),page=donut(h),render=()=>h.render(page,{prefs:{},v});
 let tree=render();const rows=all(tree,'ListRow');assert.equal(rows.length,5);
 for(const [index,percent] of [45,10,20,0].entries()){
  assert.ok(text(rows[index]).includes(' · '+percent+' %'));
  assert.equal(rows[index].props.accessibilityHint,percent+' % du cycle');
  assert.ok(text(rows[index]).includes(formatEUR(v.slices[index].amount)));
 }
 assert.equal(rows[4].props.accessibilityHint,undefined);
 rows[0].props.onPress();tree=render();const ring=first(tree,'ChartRing');
 assert.equal(ring.props.label,'Besoins');assert.equal(ring.props.amount,90000);assert.equal(ring.props.total,90000);assert.equal(ring.props.caption,'45 % du cycle');
 assert.ok(text(tree).includes('Réserve '+formatEUR(60000)+' · Dépensé '+formatEUR(30000)));
 assert.equal(all(tree,'ListRow').length,2);assert.ok(all(tree,'ListRow').every(row=>row.props.accessibilityHint===undefined&&!text(row).includes(' %')));
 ring.props.onBack();tree=render();assert.equal(first(tree,'ChartRing').props.total,200000);assert.equal(first(tree,'ListRow').props.accessibilityHint,'45 % du cycle');
});
test('donut does not invent a percentage when the cycle has no represented total',()=>{
 const h=seam(),tree=h.render(donut(h),{prefs:{},v:{...v,total:0,remaining:0,slices:v.slices.map(s=>({...s,amount:0,percent:null})),ruleDetails:{}}});
 assert.equal(first(tree,'ChartRing').props.caption,'Données indisponibles');assert.ok(all(tree,'ListRow').every(row=>row.props.accessibilityHint===undefined&&!text(row).includes(' %')));
});

test('central logo loader delays fast reads, animates only while busy, respects reduced motion and is not a sheet',()=>{
 const h=seam(),timers=new Map();let sequence=0,started=0,stopped=0,animationConfigs=[];
 const fakeSetTimeout=(fn,ms)=>{assert.equal(ms,200);timers.set(++sequence,fn);return sequence;};
 const fakeClearTimeout=id=>timers.delete(id);
 const loader=load(read('src/design/CentralRefreshLoader.tsx'),{react:h.React,'react-native':{Animated:{Value:class{setValue(){}},View:'AnimatedView',timing(_value,config){animationConfigs.push(config);return config},sequence:items=>items,loop:()=>({start(){started++},stop(){stopped++}})},View:'NativeView',StyleSheet:{absoluteFill:{position:'absolute',top:0,bottom:0,left:0,right:0}},Easing:{inOut:x=>x,quad:'quad'}},'react-native-svg':{__esModule:true,default:'Svg',Path:'Path'},'./nativeTheme':{usePresentation:()=>({light:false})},'./PullLoader':{alfredLogoPaths:['mark','shield']}},{setTimeout:fakeSetTimeout,clearTimeout:fakeClearTimeout});
 const render=(loading,reduceMotion=false)=>h.render(loader.CentralRefreshLoader,{loading,reduceMotion});
 assert.equal(render(true),null);assert.equal(timers.size,1);assert.equal(render(false),null);assert.equal(timers.size,0);assert.equal(started,0);
 render(true);const [[id,fn]]=timers;timers.delete(id);fn();let tree=render(true);
 assert.equal(tree.props.accessibilityRole,'progressbar');assert.equal(tree.props.accessibilityState.busy,true);assert.equal(tree.props.style[1].justifyContent,'center');assert.equal(all(tree,'Path').length,2);assert.equal(started,1);assert.ok(animationConfigs.every(c=>c.useNativeDriver&&!c.isInteraction));
 tree=render(true,true);assert.ok(tree);assert.equal(stopped,1);assert.equal(started,1);assert.equal(render(false,true),null);assert.equal(timers.size,0);h.unmount();
 const j=read('JalonDeux.tsx');assert.match(j,/<AlfredMessageHost feedback=\{\(error\|\|warning\|\|notice\)\?<AlertPanel kind=\{error\?'error':warning\?'warning':'notice'\}/);assert.match(j,/<CentralRefreshLoader loading=\{saving&&!pullRefreshing&&!sheetOpen\} reduceMotion=\{reduceNavigationMotion\}/);assert.match(j,/<PullLoader loading=\{pullRefreshing\} top=\{insets.top\}/);
 assert.doesNotMatch(read('src/design/CentralRefreshLoader.tsx'),/<Modal|<BottomSheet/);assert.match(read('src/design/AlertPanel.tsx'),/if\(!dialog\)return <>{feedback}<\/>/);
});
