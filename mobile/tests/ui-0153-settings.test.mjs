import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as daily from '../src/data/dailyBudget.ts';
import * as ui from '../src/design/uiProfile.ts';
import * as navigation from '../src/design/navigationVisibility.ts';
import {MemoryAlfredRepository} from '../src/data/repositories.ts';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('scroll-hide is off for every old profile, survives a real preference write, rejects invalid flags',async()=>{
 const fresh=ui.stableUi({});assert.equal(!!fresh.hideNavOnScroll,false);
 const old={version:1,theme:'system',hideAmounts:true,hideNavLabels:true,recent:3,reduceMotion:true};
 assert.equal(!!ui.stableUi({uiProfile:old}).hideNavOnScroll,false);
 const r=new MemoryAlfredRepository();await r.setPreferencesJson(JSON.stringify({dailyGoalEuros:18,uiProfile:old}));
 await daily.saveBudgetPrefs(r,{uiProfile:{...old,hideNavOnScroll:true}});
 const persisted=ui.stableUi(daily.budgetPrefs(await r.getPreferencesJson()));
 assert.equal(persisted.hideNavOnScroll,true);assert.equal(persisted.hideAmounts,true);assert.equal(persisted.recent,3);
 assert.equal(daily.budgetPrefs(await r.getPreferencesJson()).dailyGoalEuros,18);
 await assert.rejects(daily.saveBudgetPrefs(r,{uiProfile:{...persisted,hideNavOnScroll:'true'}}),/invalide/);
 assert.equal(ui.validUiProfile({...persisted,hideNavOnScroll:false}),true);
});
test('outer scroll controller uses drag/momentum thresholds without hiding on idle, jitter, top, or non-scrollable content',()=>{
 const changes=[],c=navigation.createNavigationVisibility(v=>changes.push(v)),s=(y,h=1600,viewportHeight=600)=>({y,viewportHeight,contentHeight:h});
 c.begin(s(0));c.scroll(s(100));assert.deepEqual(changes,[]);
 c.setEnabled(true);c.scroll(s(100));assert.deepEqual(changes,[]); // programmatic
 c.begin(s(0));c.scroll(s(15));c.scroll(s(25));c.scroll(s(23));assert.deepEqual(changes,[]);
 c.scroll(s(35));assert.deepEqual(changes,[true]);
 c.scroll(s(32));c.scroll(s(35));c.scroll(s(27));assert.deepEqual(changes,[true]); // jitter
 c.scroll(s(15));assert.deepEqual(changes,[true,false]);
 c.scroll(s(55));assert.deepEqual(changes,[true,false,true]);
 c.end(s(55),100);c.momentumBegin(s(52),150);c.scroll(s(25));assert.deepEqual(changes,[true,false,true,false]);c.momentumEnd(s(25));
 c.scroll(s(200));assert.equal(changes.at(-1),false);
 c.begin(s(25));c.scroll(s(80));assert.equal(changes.at(-1),true);
 c.end(s(80),200);c.momentumBegin(s(80),1000);c.scroll(s(30));assert.equal(changes.at(-1),true); // late/non-user momentum ignored
 c.scroll(s(0));assert.equal(changes.at(-1),false);c.begin(s(0,600));c.scroll(s(50,600));assert.equal(changes.at(-1),false);
 c.begin(s(0));c.scroll(s(60));assert.equal(changes.at(-1),true);
 c.setEnabled(false);assert.equal(changes.at(-1),false);c.setEnabled(true);c.scroll(s(100));assert.equal(changes.at(-1),false);
 c.begin(s(100));c.scroll(s(140));assert.equal(changes.at(-1),true);c.reset();assert.equal(changes.at(-1),false);
});

function seam(){
 const state=[],effects=[];let i=0,tree;
 const React={Fragment:'Fragment',createElement:(type,props,...children)=>({type,props:props??{},children}),
 useState(initial){const n=i++;if(!(n in state))state[n]=typeof initial==='function'?initial():initial;return [state[n],v=>{state[n]=typeof v==='function'?v(state[n]):v}]},
 useRef(initial){const n=i++;return state[n]??(state[n]={current:initial})},
 useEffect(fn,deps){const n=i++,last=state[n];if(!last||deps.some((v,j)=>v!==last[j])){state[n]=deps;effects.push(fn);}},
 useLayoutEffect(fn,deps){return React.useEffect(fn,deps);}};
 function render(component,props){i=0;tree=component(props);while(effects.length)effects.shift()();return tree;}
 function flatten(n){if(Array.isArray(n))return n.flatMap(flatten);if(!n||typeof n!=='object')return [];return [n,...flatten(n.children)];}
 return {React,render,get tree(){return tree},all:type=>flatten(tree).filter(x=>x.type===type),find:(type,label)=>flatten(tree).find(n=>n.type===type&&(label===undefined||n.props.label===label||n.props.title===label||n.props.accessibilityLabel===label)),text:text=>flatten(tree).some(n=>n.type==='Text'&&n.children.join('').includes(text))};
}
function loadComponent(path,deps){
 const code=ts.transpileModule(read(path),{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
 const module={exports:{}};new Function('require','exports','module',code)(id=>{assert.ok(id in deps,id);return deps[id]},module.exports,module);return module.exports;
}
async function settings({available=true,fail=false,reduced=false,settingsFail=false,maskStopFail=false}={}){
 const h=seam(),r=new MemoryAlfredRepository(),calls=[];let actual='original',failNext=fail,systemReduced=reduced;const resumes=new Set(),motionEvents=new Set();
 const base={...ui.stableUi({}),hideAmounts:true,hideNavOnScroll:false};await r.setPreferencesJson(JSON.stringify({uiProfile:base,dailyGoalEuros:19}));
 const mod=loadComponent('src/design/DisplaySettingsPanel.tsx',{
  react:h.React,'react-native':{Platform:{OS:'android'},AccessibilityInfo:{isReduceMotionEnabled:async()=>systemReduced,addEventListener:(_,fn)=>{motionEvents.add(fn);return {remove(){motionEvents.delete(fn)}}}},Linking:{sendIntent:async action=>{calls.push(['intent',action]);if(settingsFail)throw Error('fixture')}},AppState:{addEventListener:(_,fn)=>{resumes.add(fn);return {remove(){resumes.delete(fn)}}}},Image:'Image'},
  '../data/dailyBudget':daily,'./uiProfile':ui,'./AlertPanel':{BottomSheet:'BottomSheet'},
  './ChatGptConnector':{suspendShareForAmountMask:async becomingMasked=>{calls.push(['stopShare',becomingMasked]);if(maskStopFail&&!becomingMasked)throw Error('fixture');return !maskStopFail;}},
  './components':Object.fromEntries(['Card','List','ListRow','Button','Radio','Toggle'].map(k=>[k,k])),
  './nativeTheme':{Text:'Text',View:'View',Pressable:'Pressable'},
  './LauncherIcon':{launcherIconAvailable:available,launcherIconOptions:[{id:'original',label:'Original',image:1},{id:'forest',label:'Forêt',image:2}],getLauncherIcon:async()=>{calls.push(['read']);return actual},setLauncherIcon:async id=>{calls.push(['icon',id]);if(failNext){failNext=false;throw Error('fixture');}actual=id;}}
 });
 const props={profile:base,saving:false,save:async(fn,message)=>{calls.push(['save',message]);await fn(r);props.profile=ui.stableUi(daily.budgetPrefs(await r.getPreferencesJson()));return true;}};
 const render=()=>h.render(mod.DisplaySettingsPanel,props),flush=async()=>{await new Promise(r=>setImmediate(r));render();await new Promise(r=>setImmediate(r));render();};
 const open=async label=>{const row=h.all('ListRow').find(x=>x.props.accessibilityLabel?.startsWith(label+' ·'));assert.ok(row,label);row.props.onPress();await flush();assert.equal(h.find('BottomSheet').props.title,label);};
 const press=async(type,label)=>{const n=h.find(type,label);assert.ok(n,label);assert.ok(!n.props.disabled,label);(n.props.onPress??n.props.run)();await flush();};
 const close=()=>{h.find('BottomSheet').props.close();render();};
 render();await flush();return {...h,r,props,calls,render,flush,open,press,close,externalIcon(id){actual=id;for(const resume of resumes)resume('active');},externalMotion(reduced,emit=false){systemReduced=reduced;if(emit){for(const event of motionEvents)event(reduced)}else{for(const resume of resumes)resume('active');}}};
}
test('every settings row opens exactly its single parameter panel; cancel never saves or changes launcher',async()=>{
 const h=await settings();
 const specs=[['Thème','Radio',3],['Masquer les montants','Toggle',1],['Libellés de navigation','Toggle',1],['Ombres des cartes','Toggle',1],['Animations','Toggle',1],['Transactions récentes','Radio',10],['Masquer la barre de navigation au défilement','Toggle',1],['Icône de l’application','Pressable',2]];
 assert.equal(h.all('ListRow').length,8);
 for(const [title,kind,count] of specs){
  await h.open(title);assert.equal(h.all('BottomSheet').length,1);assert.equal(h.all(kind).length,count,title);
  if(kind!=='Radio')assert.equal(h.all('Radio').length,0);
  if(kind!=='Toggle')assert.equal(h.all('Toggle').length,0);
  h.close();assert.equal(h.all('BottomSheet').length,0);
 }
 assert.equal(h.calls.filter(c=>c[0]!=='read').length,0);
});
test('saving a single parameter merges only that key into the freshest profile and uses the existing write lane exactly once',async()=>{
 const h=await settings();await h.open('Thème');await h.press('Radio','Clair');
 await daily.saveBudgetPrefs(h.r,{uiProfile:{...h.props.profile,recent:9,hideAmounts:false}}); // other edit after opening
 await h.press('Button','Appliquer');assert.equal(h.all('BottomSheet').length,0);
 let p=ui.stableUi(daily.budgetPrefs(await h.r.getPreferencesJson()));
 assert.equal(p.theme,'light');assert.equal(p.recent,9);assert.equal(p.hideAmounts,false);assert.equal(p.hideNavOnScroll,false);
 assert.equal(daily.budgetPrefs(await h.r.getPreferencesJson()).dailyGoalEuros,19);
 await h.open('Masquer la barre de navigation au défilement');await h.press('Toggle','Masquer au défilement');
 const apply=h.find('Button','Appliquer').props.onPress;apply();apply();await h.flush();
 p=ui.stableUi(daily.budgetPrefs(await h.r.getPreferencesJson()));assert.equal(p.hideNavOnScroll,true);
 assert.equal(h.calls.filter(c=>c[0]==='save').length,2);
});
test('amount visibility changes stop sharing in the local write lane; failed stop cannot reveal amounts',async()=>{
 const h=await settings();await h.open('Masquer les montants');await h.press('Toggle','Masquer les montants');await h.press('Button','Appliquer');
 assert.equal(ui.stableUi(daily.budgetPrefs(await h.r.getPreferencesJson())).hideAmounts,false);assert.deepEqual(h.calls.filter(c=>c[0]==='stopShare'),[['stopShare',false]]);
 await h.open('Masquer les montants');await h.press('Toggle','Masquer les montants');await h.press('Button','Appliquer');
 assert.equal(ui.stableUi(daily.budgetPrefs(await h.r.getPreferencesJson())).hideAmounts,true);assert.deepEqual(h.calls.filter(c=>c[0]==='stopShare'),[['stopShare',false],['stopShare',true]]);
 const blocked=await settings({maskStopFail:true});await blocked.open('Masquer les montants');await blocked.press('Toggle','Masquer les montants');await blocked.press('Button','Appliquer');
 assert.equal(ui.stableUi(daily.budgetPrefs(await blocked.r.getPreferencesJson())).hideAmounts,true);assert.ok(blocked.find('BottomSheet','Masquer les montants'));
});
test('launcher gallery reads the actual choice, never changes on preview/dismiss, applies explicitly and refreshes on resume',async()=>{
 const h=await settings();await h.open('Icône de l’application');
 assert.equal(h.find('Pressable','Original').props.accessibilityState.checked,true);
 await h.press('Pressable','Forêt');assert.equal(h.find('Pressable','Forêt').props.accessibilityState.checked,true);h.close();
 assert.equal(h.calls.filter(c=>c[0]==='icon').length,0);
 await h.open('Icône de l’application');assert.equal(h.find('Pressable','Original').props.accessibilityState.checked,true);
 await h.press('Pressable','Forêt');await h.press('Button','Appliquer');assert.equal(h.calls.filter(c=>c[0]==='icon').length,1);assert.ok(h.text('Icône enregistrée'));
 h.externalIcon('original');await h.flush();await h.open('Icône de l’application');assert.equal(h.find('Pressable','Original').props.accessibilityState.checked,true);
 assert.equal(h.calls.filter(c=>c[0]==='save').length,0);
});
test('launcher failure stays unconfirmed with explicit retry and unavailable native support makes no native call',async()=>{
 const h=await settings({fail:true});await h.open('Icône de l’application');await h.press('Pressable','Forêt');await h.press('Button','Appliquer');
 assert.ok(h.find('BottomSheet','Icône de l’application'));assert.ok(h.text('n’a pas été confirmé'));assert.ok(h.find('Button','Appliquer').props.disabled);await h.press('Button','Réessayer');
 assert.equal(h.find('Pressable','Original').props.accessibilityState.checked,true);
 const absent=await settings({available:false});await absent.open('Icône de l’application');assert.ok(absent.text('pas disponible'));assert.equal(absent.calls.length,0);assert.ok(absent.find('Button','Appliquer').props.disabled);
});
test('navigation bar native animation uses non-layout properties, disables invisible hits, and respects reduced motion',()=>{
 const h=seam(),moves=[],animated={View:'AnimatedView',Value:class{constructor(v){this.v=v}interpolate(config){return config}stopAnimation(){}setValue(v){moves.push(['value',v]);this.v=v}},timing(_,config){moves.push(['animation',config]);return {start(){},stop(){}}}};
 const mod=loadComponent('src/design/NavigationTabs.tsx',{react:h.React,'react-native':{Animated:animated,Easing:{out:fn=>fn,cubic:()=>{}},AccessibilityInfo:{}},'./nativeTheme':{View:'View',Text:'Text',Pressable:'Pressable'},'./navigationVisibility':navigation,'react-native-svg':{default:'Svg',Defs:'Defs',LinearGradient:'LinearGradient',Stop:'Stop',Rect:'Rect'}});
 const props={tabs:[{id:'home',label:'Budget'}],active:'home',hideLabels:false,light:false,bottomInset:0,renderIcon:()=>null,onPick(){},onHeight(){},height:70,hidden:false,reduceMotion:false};
 h.render(mod.NavigationTabs,props);assert.equal(h.tree.props.pointerEvents,'box-none');
 props.hidden=true;h.render(mod.NavigationTabs,props);assert.equal(h.tree.props.pointerEvents,'none');assert.equal(h.tree.props.importantForAccessibility,'no-hide-descendants');assert.equal(h.tree.props.accessibilityElementsHidden,true);
 assert.ok(moves.some(x=>x[0]==='animation'&&x[1].toValue===1&&x[1].useNativeDriver===true));
 const pill=h.tree.children.find(n=>n.type==='AnimatedView');assert.deepEqual(pill.props.style.transform[0].translateY.outputRange,[0,92]);assert.equal(pill.props.style.bottom,10);assert.equal(h.tree.props.style.bottom,0);assert.equal(h.tree.props.style.transform,undefined);
 props.hidden=false;props.reduceMotion=true;h.render(mod.NavigationTabs,props);assert.deepEqual(moves.at(-1),['value',0]);assert.equal(h.tree.props.pointerEvents,'box-none');
});
test('true Android entry uses individual settings, only outer vertical scroll, modal guard, and stable donut-level transition keys',()=>{
 const j=read('JalonDeux.tsx'),nav=read('src/design/NavigationTabs.tsx'),p=read('src/design/AlertPanel.tsx');
 assert.match(j,/<DisplaySettingsPanel \{\.\.\.props\}/);
 assert.match(j,/useNavigationVisibility\(isPrimary&&!!profile.hideNavOnScroll,keyboardOpen\|\|sheetOpen\|\|pullRefreshing\|\|saving\|\|!data,section\)/);
 assert.match(j,/<AlfredSheets onVisibilityChange=\{setSheetOpen\}>/);assert.match(p,/onVisibilityChange\?\.\(visible\)/);
 assert.match(j,/<KeyboardScroll ref=\{scroll\}[^\n]*paddingTop:PAGE_CONTENT_TOP,paddingBottom:keyboardOpen\?24:\(isPrimary\?navHeight\+34:24\)\+insets.bottom/);
 assert.match(j,/bounces=\{false\} \{\.\.\.navigationVisibility.handlers\}/);
 assert.match(j,/navigationVisibility.reveal\(\);setSection\(change.current.section\)/);
 assert.match(j,/name:"showNavigation"/);assert.match(nav,/screenReaderChanged/);
 assert.match(j,/transitionKey=level\?'rule:'\+level.id:'root',reduceMotion=stableUi\(prefs\).reduceMotion/);
 assert.match(j,/<ChartRing slices=\{segments\} transitionKey=\{transitionKey\} reduceMotion=\{reduceMotion\}/);
 assert.match(j,/<RingLegendTransition transitionKey=\{transitionKey\} reduceMotion=\{reduceMotion\}/);
});

test('visibility hook resets on route/modal/keyboard blockers and remains visible for accessibility readers',async()=>{
 const h=seam();let readerChanged;const mod=loadComponent('src/design/NavigationTabs.tsx',{react:h.React,'react-native':{Animated:{},Easing:{},AccessibilityInfo:{isScreenReaderEnabled:async()=>false,addEventListener:(_,fn)=>{readerChanged=fn;return{remove(){}}}}},'./nativeTheme':{View:'View',Text:'Text',Pressable:'Pressable'},'./navigationVisibility':navigation,'react-native-svg':{default:'Svg',Defs:'Defs',LinearGradient:'LinearGradient',Stop:'Stop',Rect:'Rect'}});
 const props={enabled:true,blocked:false,route:'home'},paint=()=>h.render(p=>mod.useNavigationVisibility(p.enabled,p.blocked,p.route),props),e=y=>({nativeEvent:{contentOffset:{y},layoutMeasurement:{height:600},contentSize:{height:1500}}});
 paint();assert.deepEqual(h.tree.handlers,{});await new Promise(r=>setImmediate(r));paint();
 h.tree.handlers.onScrollBeginDrag(e(0));h.tree.handlers.onScroll(e(50));paint();assert.equal(h.tree.hidden,true);
 props.blocked=true;paint();assert.equal(h.tree.hidden,false);assert.deepEqual(h.tree.handlers,{});
 props.blocked=false;paint();h.tree.handlers.onScrollBeginDrag(e(0));h.tree.handlers.onScroll(e(50));paint();assert.equal(h.tree.hidden,true);
 props.route='pockets';paint();paint();assert.equal(h.tree.hidden,false);
 h.tree.handlers.onScrollBeginDrag(e(0));h.tree.handlers.onScroll(e(50));paint();assert.equal(h.tree.hidden,true);
 readerChanged(true);paint();assert.equal(h.tree.hidden,false);assert.deepEqual(h.tree.handlers,{});
});

import * as paliers from '../src/design/thresholdSettings.ts';
import * as budgetDomain from '../src/domain/budget.ts';
import * as indicators from '../src/domain/budgetIndicators.ts';
import {createTestAccount,readCents} from '../src/data/reservation.ts';
test('one threshold changes only its own slot; invalid indices, bounds or equal neighbours are rejected',()=>{
 const r=[20,50,80,110],c=[500,1500,2500,4000];
 assert.deepEqual(paliers.rhythmThresholdEdit(r,1,55),[20,55,80,110]);assert.deepEqual(r,[20,50,80,110]);
 for(const [i,n] of [[-1,15],[4,15],[.5,15],[1,20],[1,80],[0,0],[3,1001],[2,NaN]])assert.equal(paliers.rhythmThresholdEdit(r,i,n),null);
 assert.deepEqual(paliers.comfortThresholdEdit(c,2,2201),[500,1500,2201,4000]);assert.deepEqual(c,[500,1500,2500,4000]);
 for(const [i,n] of [[1,500],[2,4000],[0,0],[3,100000001],[3,5000.5],[1,null]])assert.equal(paliers.comfortThresholdEdit(c,i,n),null);
});
test('Rythme & confort entry opens one threshold field, validates fresh neighbours and preserves each account’s thresholds and unit',async()=>{
 const h=seam(),r=new MemoryAlfredRepository(),day='2026-12-31',a=await createTestAccount(r,'Compte fictif A',100000,day),b=await createTestAccount(r,'Compte fictif B',100000,day);
 await daily.saveBudgetPrefs(r,{weatherThresholds:[20,50,80,110]});await daily.saveAccountComfortThresholds(r,a,[500,1500,2500,4000]);await daily.saveAccountComfortThresholds(r,b,[100,200,300,400]);await daily.saveAccountRhythm(r,a,'week');
 const src=read('JalonDeux.tsx'),weather=src.slice(src.indexOf('type WeatherEditor='),src.indexOf('function DailyGoalSettings'))+'\nexport {WeatherSettings};';
 const code=ts.transpileModule(weather,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,module={exports:{}};
 const globals={React:h.React,useState:h.React.useState,useRef:h.React.useRef,Card:'Card',CardTitle:'CardTitle',Text:'Text',View:'View',List:'List',ListRow:'ListRow',Link:'Link',Button:'Button',BottomSheet:'BottomSheet',Field:'Field',RhythmGauge:'RhythmGauge',AccountCard:'AccountCard',s:{},RHYTHM_LEVELS:indicators.RHYTHM_LEVELS,COMFORT_LEVELS:indicators.COMFORT_LEVELS,DEFAULT_WEATHER_THRESHOLDS:budgetDomain.DEFAULT_WEATHER_THRESHOLDS,DEFAULT_COMFORT_THRESHOLDS:indicators.DEFAULT_COMFORT_THRESHOLDS,rhythmThresholdEdit:paliers.rhythmThresholdEdit,comfortThresholdEdit:paliers.comfortThresholdEdit,readCents,euroInput:n=>(n/100).toFixed(2).replace('.',','),formatEUR:n=>(n/100).toFixed(2)+' €',...daily};
 new Function('module','exports',...Object.keys(globals),code)(module,module.exports,...Object.values(globals));
 const accounts=(await r.loadAll()).accounts,props={prefs:daily.budgetPrefs(await r.getPreferencesJson()),rows:accounts.map(account=>({account})),saving:false,save:async fn=>{try{await fn(r);props.prefs=daily.budgetPrefs(await r.getPreferencesJson());return true;}catch{return false;}}};
 const paint=()=>h.render(module.exports.WeatherSettings,props),flush=async()=>{await new Promise(r=>setImmediate(r));paint();await new Promise(r=>setImmediate(r));paint();};
 const editValue=value=>{h.find('Field').props.set(value);paint();};
 const submit=async()=>{h.find('Button','Enregistrer le palier').props.onPress();await flush();};
 paint();assert.equal(h.all('ListRow').length,6);assert.equal(h.all('ListRow')[0].props.onPress,undefined);
 h.all('ListRow')[3].props.onPress();paint();assert.equal(h.find('BottomSheet').props.title,indicators.RHYTHM_LEVELS[3].label);assert.equal(h.all('Field').length,1);
 editValue('80');assert.equal(h.find('Button','Enregistrer le palier').props.disabled,true);
 editValue('55');assert.equal(h.find('Button','Enregistrer le palier').props.disabled,false);
 await daily.saveBudgetPrefs(r,{weatherThresholds:[20,50,52,110]}); // neighbour changes while panel is open
 await submit();assert.ok(h.find('BottomSheet'));assert.deepEqual(daily.budgetPrefs(await r.getPreferencesJson()).weatherThresholds,[20,50,52,110]);
 editValue('51');await submit();assert.equal(h.all('BottomSheet').length,0);assert.deepEqual(props.prefs.weatherThresholds,[20,51,52,110]);
 const page=h.find('AccountCard').props.renderPage(a),flatten=n=>Array.isArray(n)?n.flatMap(flatten):n&&typeof n==='object'?[n,...flatten(n.children)]:[];
 const rows=flatten(page).filter(n=>n.type==='ListRow');assert.equal(rows.length,6);
 rows[4].props.onPress();paint();assert.equal(h.find('BottomSheet').props.title,indicators.COMFORT_LEVELS[4]);assert.equal(h.all('Field').length,1);assert.equal(h.find('Field').props.monetary,true);
 editValue('24,00');await submit();assert.deepEqual(daily.accountComfortThresholds(props.prefs,a),[500,1500,2400,4000]);assert.deepEqual(daily.accountComfortThresholds(props.prefs,b),[100,200,300,400]);assert.equal(daily.accountRhythm(props.prefs,a),'week');
 h.find('Link','Rétablir les paliers de rythme par défaut').props.run();paint();assert.equal(h.all('Field').length,0);assert.ok(h.find('BottomSheet','Rétablir les paliers de rythme'));h.find('BottomSheet').props.close();paint();assert.deepEqual(props.prefs.weatherThresholds,[20,51,52,110]);
});

test('Animations panel warns only for actual Android reduced motion, refreshes after settings, never changes system preference',async()=>{
 const h=await settings({reduced:true});await h.open('Animations');
 assert.equal(h.find('Toggle','Réduire les animations').props.selected,false);assert.ok(h.text('Android réduit les animations'));
 await h.press('Button','Réglages d’accessibilité Android');assert.ok(h.calls.some(c=>c[0]==='intent'&&c[1]==='android.settings.ACCESSIBILITY_SETTINGS'));
 assert.equal(h.calls.filter(c=>c[0]==='save').length,0);h.externalMotion(false);await h.flush();assert.ok(!h.text('Android réduit les animations'));
 h.externalMotion(true,true);await h.flush();assert.ok(h.text('Android réduit les animations'));
 h.close();assert.equal(h.all('BottomSheet').length,0);
 const f=await settings({reduced:true,settingsFail:true});await f.open('Animations');await f.press('Button','Réglages d’accessibilité Android');assert.ok(f.text('Impossible d’ouvrir les réglages'));
});
