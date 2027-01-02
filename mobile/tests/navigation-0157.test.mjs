import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as navigation from '../src/design/navigationVisibility.ts';
import {routeChange} from '../src/design/routeNavigation.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const React={createElement:(type,props,...children)=>({type,props:props??{},children}),useRef:initial=>({current:initial}),useEffect(){},useSyncExternalStore:(_subscribe,getSnapshot)=>getSnapshot()};
const flatten=n=>Array.isArray(n)?n.flatMap(flatten):n&&typeof n==='object'?[n,...flatten(n.children)]:[];
const all=(n,t)=>flatten(n).filter(x=>x.type===t);const first=(n,t)=>all(n,t)[0];
const comp=(path,deps)=>{const code=ts.transpileModule(read(path),{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;const module={exports:{}};new Function('require','exports','module',code)(id=>{assert.ok(id in deps,id);return deps[id]},module.exports,module);return module.exports;};
const svg={__esModule:true,default:'Svg',Defs:'Defs',Stop:'Stop',LinearGradient:'LinearGradient',Rect:'Rect',Path:'Path',Line:'Line',Circle:'Circle'};
const baseTheme={View:'View',Text:'Text',Pressable:'Pressable',TextInput:'TextInput'};
const nav=comp('src/design/NavigationTabs.tsx',{react:React,'react-native-svg':svg,'react-native':{Animated:{View:'AnimatedView',Value:class{interpolate(c){return c}}},AccessibilityInfo:{},Easing:{}},'./nativeTheme':baseTheme,'./navigationVisibility':navigation});
function primary(){
 const src=read('JalonDeux.tsx'),code=ts.transpileModule(src.slice(src.indexOf('const tabs=['),src.indexOf('function today()')),{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 return new Function('React','Icon',code+'\nreturn {tabs,NavIcon};')(React,'Icon');
}
test('real primary navigation renders exactly three equally wide tabs and the approved vector icons',()=>{
 const {tabs,NavIcon}=primary();assert.deepEqual(tabs.map(t=>[t.id,t.label,t.icon]),[['home','Budget','navBudget'],['pockets','Pochettes','navPockets'],['forecast','Analyse','navAnalysis']]);
 const icons=comp('src/design/PocketIcons.tsx',{react:React,'react-native-svg':svg});
 const shapes=[];
 for(const t of tabs){const e=NavIcon({id:t.id,color:'#123456'});assert.equal(e.type,'Icon');assert.equal(e.props.size,23);const path=first(icons.Icon(e.props),'Path');assert.equal(path.props.stroke,'#123456');assert.equal(path.props.strokeLinecap,'round');assert.equal(path.props.strokeWidth,2);shapes.push(path.props.d);}
 assert.match(shapes[0],/a9 9 0 0 1 18 0/);assert.match(shapes[1],/M7 15h10/);assert.match(shapes[2],/M4 21.*M10 21.*M16 21/);
 const picked=[],props={tabs,active:'pockets',hideLabels:false,light:false,bottomInset:14,renderIcon:(id,selected)=>NavIcon({id,color:selected?'selected':'unselected'}),onPick:id=>picked.push(id),onHeight(){},reduceMotion:true};
 const tree=nav.NavigationTabs(props),items=all(tree,'Pressable');assert.equal(items.length,3);assert.ok(items.every(t=>t.props.style.flex===1&&t.props.style.minHeight>=44&&t.props.accessibilityRole==='tab'));assert.deepEqual(items.map(x=>x.props.accessibilityState.selected),[false,true,false]);assert.equal(first(items[1],'Icon').props.color,'selected');items[2].props.onPress();assert.deepEqual(picked,['forecast']);
 assert.equal(all(tree,'Text').length,3);const inMenu=nav.NavigationTabs({...props,active:'menu',hideLabels:true});assert.deepEqual(all(inMenu,'Pressable').map(x=>x.props.accessibilityState.selected),[false,false,false]);assert.equal(all(inMenu,'Text').length,0);assert.deepEqual(all(inMenu,'Pressable').map(x=>x.props.accessibilityLabel),['Budget','Pochettes','Analyse']);
});
const topBar=(light,version,os='android')=>comp('src/design/PageTopBar.tsx',{react:React,'react-native':{Platform:{OS:os,Version:version}},'expo-blur':{BlurView:'BlurView'},'react-native-svg':svg,'./nativeTheme':{...baseTheme,usePresentation:()=>({light})},'./PocketIcons':{Icon:'Icon'}});
const topControls=tree=>tree.children[1],topDecor=tree=>tree.children[0]||null;
test('top bar extends edge to edge, controls respect safe insets and title stays centered and sharp',()=>{
 for(const light of [false,true]){
  const top=topBar(light,31);
  let menu=0,back=0;const props={topInset:26,leftInset:8,rightInset:12,onMenu:()=>menu++},home=top.PageTopBar({...props,title:'Janvier 2027'}),secondary=top.PageTopBar({...props,title:'Paramètres',onBack:()=>back++});
  assert.equal(first(home,'Text').children[0],'Janvier 2027');assert.equal(home.props.style.top,0);assert.equal(home.props.style.left,0);assert.equal(home.props.style.right,0);assert.equal(home.props.style.position,'absolute');assert.equal(home.props.style.backgroundColor,undefined);assert.equal(home.props.pointerEvents,'box-none');
  assert.equal(home.props.style.height,26+top.PAGE_BACKDROP_HEIGHT);assert.equal(top.PAGE_CONTENT_TOP,top.PAGE_BACKDROP_HEIGHT+6);
  assert.deepEqual(topControls(home).props.style,{position:'absolute',top:26,left:8,right:12,height:60});
  assert.equal(home.props.style.height-(26+6+48),16);
  assert.equal(topDecor(home),null);
  const title=first(secondary,'Text');assert.equal(title.children[0],'Paramètres');assert.equal(title.props.accessibilityRole,'header');assert.equal(title.props.style.textAlign,'center');assert.equal(title.props.numberOfLines,1);
  const titleContainer=topControls(secondary).children[0];assert.equal(titleContainer.props.pointerEvents,'none');assert.equal(titleContainer.props.style.left,titleContainer.props.style.right);
  const controls=topControls(secondary).children.filter(n=>typeof n?.type==='function').map(n=>n.type(n.props));assert.equal(controls.length,2);
  for(const button of controls){assert.equal(button.type,'Pressable');assert.equal(button.props.accessibilityRole,'button');const st=button.props.style;assert.equal(st.width,48);assert.equal(st.height,48);assert.equal(st.borderRadius,24);assert.equal(st.position,'absolute');assert.equal(st.top,6);assert.equal(st.backgroundColor,light?'#f1f5f9':'#242435');assert.equal(first(button,'Icon').props.color,light?'#334155':'#f1f5f9');button.props.onPress();}
  assert.deepEqual(controls.map(n=>n.props.accessibilityLabel),['Retour','Ouvrir le menu']);assert.deepEqual(controls.map(n=>first(n,'Icon').props.name),['back','menu']);assert.equal(controls[0].props.style.left,16);assert.equal(controls[1].props.style.right,16);assert.equal(back,1);assert.equal(menu,1);
  const rootMenu=top.PageTopBar({...props,title:'Menu',onBack:()=>back++,onMenu:undefined});assert.equal(topControls(rootMenu).children.filter(n=>typeof n?.type==='function').length,1);const blocked=top.PageTopBar({...props,blocked:true});assert.equal(blocked.props.pointerEvents,'none');assert.equal(blocked.props.accessibilityElementsHidden,true);const hidden=top.PageTopBar({...props,hidden:true});assert.equal(hidden.props.style.opacity,0);assert.equal(hidden.props.style.height,26+top.PAGE_BACKDROP_HEIGHT);assert.equal(hidden.props.pointerEvents,'none');
 }
});
test('full-width top backdrop uses a single lighter blur and bottom fade, with translucent fallback',()=>{
 for(const light of [false,true])for(const version of [30,31,35])for(const reduceMotion of [false,true]){
  const top=topBar(light,version),backdrop=top.createPageTitleBackdrop(),props={title:'Rythme et confort',topInset:24,leftInset:8,rightInset:12,onMenu(){},onBack(){},backdrop,reduceMotion};
  const paint=(overrides={})=>top.PageTopBar({...props,...overrides});
  assert.equal(topDecor(paint()),null);
  backdrop.scroll(15);
  const tree=paint(),title=topControls(tree).children[0],entry=topDecor(tree),layer=entry.type(entry.props);
  assert.equal(title.props.style.left,72);assert.equal(title.props.style.right,72);assert.equal(title.props.pointerEvents,'none');assert.equal(tree.props.style.backgroundColor,undefined);
  assert.equal(tree.props.style.height,24+top.PAGE_BACKDROP_HEIGHT);assert.deepEqual(layer.props.style,{position:'absolute',left:0,right:0,top:0,bottom:0,overflow:'hidden'});
  assert.equal(layer.props.pointerEvents,'none');assert.equal(layer.props.accessible,false);assert.equal(layer.props.importantForAccessibility,'no-hide-descendants');
  const native=version>=31&&!reduceMotion,blur=first(layer,'BlurView');
  if(native){assert.equal(all(layer,'BlurView').length,1);assert.equal(blur.props.experimentalBlurMethod,'dimezisBlurView');assert.equal(blur.props.blurReductionFactor,4);assert.ok(blur.props.intensity>0&&blur.props.intensity<44);assert.equal(blur.props.tint,light?'light':'dark');assert.equal(blur.props.pointerEvents,'none');assert.equal(blur.props.style.left,0);assert.equal(blur.props.style.right,0);}
  else assert.equal(blur,undefined);
  const stops=all(layer,'Stop'),fill=first(layer,'Rect'),height=tree.props.style.height;
  assert.equal(fill.props.width,'100%');assert.equal(fill.props.height,height);assert.equal(fill.props.fill,'url(#topBarTint)');
  assert.equal(stops[0].props.offset,'0%');assert.equal(stops[1].props.offset,(24+54)/height);assert.equal(stops[2].props.offset,'100%');
  const alpha=stops[0].props.stopOpacity;assert.ok(alpha>0&&alpha<1);if(!native)assert.ok(alpha>=.7);
  assert.equal(stops[1].props.stopOpacity,alpha);assert.equal(stops[2].props.stopOpacity,0);
  assert.ok(stops.every(stop=>stop.props.stopColor===(light?'#f8fafc':'#0d0d1a')));
  assert.equal(first(layer,'Text'),undefined);assert.equal(first(tree,'Text').children[0],props.title);assert.equal(first(tree,'Text').props.accessibilityRole,'header');assert.equal(topControls(tree).children.filter(n=>typeof n?.type==='function').length,2);
  assert.equal(topDecor(paint({blocked:true})),null);assert.equal(topDecor(paint({hidden:true})),null);
  assert.ok(topDecor(paint({title:undefined}))); // even a page without a title protects its controls
  backdrop.scroll(0);assert.equal(topDecor(paint()),null);
 }
});
test('top backdrop threshold notifies only on actual changes, with hysteresis and clean route reset',()=>{
 const top=topBar(false,31),backdrop=top.createPageTitleBackdrop(),changes=[],unsubscribe=backdrop.subscribe(()=>changes.push(backdrop.getSnapshot()));
 for(const y of [-10,NaN,0,4,6])backdrop.scroll(y);
 assert.deepEqual(changes,[]);
 backdrop.scroll(7);for(let y=8;y<1000;y++)backdrop.scroll(y);
 for(const y of [8,6,5])backdrop.scroll(y);
 assert.deepEqual(changes,[true]);
 backdrop.scroll(4);backdrop.scroll(9);backdrop.reset();backdrop.reset();assert.deepEqual(changes,[true,false,true,false]);
 unsubscribe();backdrop.scroll(9);assert.deepEqual(changes,[true,false,true,false]);
 const j=read('JalonDeux.tsx'),start=j.indexOf('onScroll={e=>{if(route.current.section!==section)return;titleBackdrop.scroll'),end=j.indexOf('\n',start);
 assert.ok(start>=0);
 const handler=j.slice(start+'onScroll={'.length,end-1);
 for(const section of ['home','menu']){
  let scrolled=[],nav=[];const route={current:{section}};
  const fn=new Function('route','section','titleBackdrop','navigationVisibility','return '+handler)(route,section,{scroll:y=>scrolled.push(y)},{handlers:{onScroll:e=>nav.push(e)}});
  const event={nativeEvent:{contentOffset:{y:25}}};fn(event);assert.deepEqual(scrolled,[25]);assert.deepEqual(nav,[event]);
  route.current.section='pockets';fn(event);assert.deepEqual(scrolled,[25]);assert.deepEqual(nav,[event]); // stale screen cannot trigger blur
 }
 assert.match(j,/backdrop=\{titleBackdrop\} reduceMotion=\{reduceNavigationMotion\}/);
});
test('actual screen route callbacks restore originating tab and account; Menu returns without cycles and tabs have direction',()=>{
 const j=read('JalonDeux.tsx'),code=ts.transpileModule(j.slice(j.indexOf('  const showRoute='),j.indexOf('  useEffect(()=>{const sub=BackHandler')), {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const primaryIds=['home','pockets','forecast'];
 for(const origin of primaryIds){
  let section=origin,selected='account-A',closed=0,revealed=0,backdropResets=0,motion={epoch:0,direction:0};const route={current:{section,selected}},stack={current:[]},scroll={current:{scrollTo:()=>assert.fail('scroll reset before destination commit')}},navigationVisibility={reveal:()=>revealed++},titleBackdrop={reset:()=>backdropResets++};
  const get=()=>new Function('route','stack','primaryIds','navigationVisibility','titleBackdrop','setSection','setSelected','setAccountSheetId','setReminderEditor','setPageMotion','scroll','routeChange',code+'\nreturn {navigate,tabTo,back,showRoute};')(route,stack,primaryIds,navigationVisibility,titleBackdrop,v=>section=v,v=>selected=v,v=>{assert.equal(v,null);closed++},v=>assert.equal(v,null),fn=>motion=fn(motion),scroll,routeChange);
  const actions=get();actions.navigate('menu');assert.deepEqual(stack.current,[{section:origin,selected:'account-A'}]);assert.equal(section,'menu');assert.equal(motion.direction,1);
  actions.navigate('settings','account-B');assert.equal(section,'settings');assert.equal(selected,'account-B');
  actions.navigate('menu');assert.equal(section,'menu');assert.equal(selected,'account-A');assert.equal(motion.direction,-1);assert.equal(stack.current.length,1);
  actions.back();assert.equal(section,origin);assert.equal(selected,'account-A');assert.equal(stack.current.length,0);
  actions.navigate('menu');actions.back();assert.equal(section,origin);
  actions.tabTo('forecast');assert.equal(section,'forecast');assert.equal(stack.current.length,0);if(origin!=='forecast')assert.equal(motion.direction,1);
  actions.tabTo('pockets');assert.equal(section,'pockets');assert.equal(motion.direction,-1);
  actions.navigate('operations',null);actions.navigate('menu');assert.equal(section,'menu');actions.back();assert.equal(section,'operations');assert.equal(selected,null);actions.back();assert.equal(section,'pockets');
  actions.showRoute({kind:'widget',section:'home',scope:undefined});assert.equal(section,'home');assert.equal(selected,undefined);assert.equal(stack.current.length,0);
  const epoch=motion.epoch;actions.tabTo('home');assert.equal(section,'home');assert.equal(motion.direction,0);assert.equal(motion.epoch,epoch+1); // explicit same-section reset, no motion
  assert.equal(revealed,closed);assert.equal(backdropResets,closed);assert.equal(motion.epoch,closed);
 }
 assert.match(j,/<PageTopBar title=\{section==='home'\?monthLabel:currentTitle\}/);assert.match(j,/onBack=\{isPrimary\?undefined:back\} onMenu=\{section==='menu'\?undefined:\(\)=>navigate\('menu'\)\}/);
 assert.match(j,/if\(keyboardOpen\|\|route.current.section==='home'&&!stack.current.length\)return false;back\(\);return true/);assert.match(j,/hidden=\{keyboardOpen\}/);assert.match(j,/if\(route.current.section!==section\)return;route.current=\{...route.current,selected:id\};setSelected\(id\)/);
});
test('persistent screen scroller resets once in the destination layout commit, even for an inert route or reduced/keyboard motion',()=>{
 const j=read('JalonDeux.tsx'),start=j.indexOf('  useLayoutEffect(()=>{if(pageMotion.epoch>0)');assert.ok(start>=0);
 const source=j.slice(start,j.indexOf('\n',start)),scrollCalls=[];
 const scroll={current:{scrollTo:opts=>scrollCalls.push(opts)}};let dependencies,queued;
 const run=new Function('useLayoutEffect','pageMotion','scroll','keyboardOpen','reduceNavigationMotion',source);
 const render=(motion,keyboard=false,reduced=false)=>run((fn,deps)=>{if(!dependencies||deps.some((v,i)=>v!==dependencies[i])){dependencies=deps;queued=fn}},motion,scroll,keyboard,reduced);
 const commit=()=>{const fn=queued;queued=undefined;fn?.()};
 render({epoch:0,direction:0});commit();assert.equal(scrollCalls.length,0);
 render({epoch:1,direction:1});assert.equal(scrollCalls.length,0);commit();assert.deepEqual(scrollCalls,[{y:0,animated:false}]);
 render({epoch:1,direction:1},true);commit();assert.equal(scrollCalls.length,1); // keyboard open alone is not navigation
 render({epoch:2,direction:0},true,true);commit();assert.equal(scrollCalls.length,2);
 render({epoch:3,direction:-1},false,true);commit();assert.equal(scrollCalls.length,3);assert.ok(scrollCalls.every(o=>o.y===0&&!o.animated));
});
test('route state preserves undefined account exactly, caps history without losing origin, and repeated Menu never nests',()=>{
 const primary=['home','pockets','forecast'];let state={current:{section:'forecast',selected:undefined},stack:[],direction:0};const run=action=>state=routeChange(state.current,state.stack,action,primary,'home','menu');
 run({kind:'push',section:'menu'});run({kind:'push',section:'settings',scope:'account-B'});run({kind:'back'});assert.equal(state.current.selected,undefined);
 const prev=state;run({kind:'push',section:'menu'});assert.deepEqual(state.stack,prev.stack);assert.equal(state.direction,0);
 for(let i=0;i<80;i++)run({kind:'push',section:'nested-'+i});
 assert.equal(state.stack.length,30);assert.equal(state.stack[0].section,'forecast');
 while(state.stack.length)run({kind:'back'});
 assert.deepEqual(state.current,{section:'forecast',selected:undefined});
});
test('independent system scrim is semi-opaque for gesture and three-button insets; hidden tabs leave it alone',()=>{
 assert.equal(nav.SystemNavigationShade({bottomInset:0,light:false}),null);assert.equal(nav.SystemNavigationShade({bottomInset:NaN,light:false}),null);
 for(const inset of [16,48])for(const light of [false,true]){
  const shade=nav.SystemNavigationShade({bottomInset:inset,light}),st=shade.props.style;
  assert.equal(shade.props.pointerEvents,'none');assert.equal(shade.props.importantForAccessibility,'no-hide-descendants');assert.equal(st.height,inset);assert.equal(st.bottom,0);assert.equal(st.left,0);assert.equal(st.right,0);assert.ok(st.opacity>.5&&st.opacity<1);assert.equal(st.backgroundColor,light?'#e2e8f0':'#0d0d1a');
 }
});
function shadeGeometry(inset,light,hidden=false,height=64){
 const tree=nav.NavigationTabs({tabs:primary().tabs,active:'home',hideLabels:false,light,bottomInset:inset,renderIcon:()=>null,onPick(){},onHeight(){},hidden,height,reduceMotion:true});
 const child=tree.children[0],shade=child.type(child.props),pill=tree.children[1];
 return {tree,shade,pill,stops:all(shade,'Stop')};
}
test('floating shade is full width, fades with tabs but does not translate or steal scroll/IME handling',()=>{
 const {tree,shade,pill,stops}=shadeGeometry(16,false,true);
 assert.equal(tree.props.pointerEvents,'none');assert.equal(tree.props.accessibilityElementsHidden,true);assert.equal(tree.props.style.transform,undefined);assert.deepEqual(tree.props.style.opacity.outputRange,[1,0]);
 assert.deepEqual(pill.props.style.transform[0].translateY.outputRange,[0,102]);assert.equal(pill.props.style.bottom,26);assert.equal(tree.props.style.bottom,0);assert.equal(tree.props.style.left,0);assert.equal(tree.props.style.right,0);
 assert.equal(shade.props.pointerEvents,'none');assert.equal(shade.props.importantForAccessibility,'no-hide-descendants');assert.equal(first(shade,'Rect').props.fill,'url(#floatingNavigationShade)');assert.equal(first(shade,'Rect').props.width,'100%');assert.equal(stops.at(-1).props.stopOpacity,1);assert.equal(shade.props.style.bottom,0);assert.equal(shade.props.style.left,0);assert.equal(shade.props.style.right,0);
 assert.equal(shadeGeometry(16,false).tree.props.pointerEvents,'box-none');
 const j=read('JalonDeux.tsx');assert.match(j,/Platform.OS==='android'&&!keyboardOpen&&!sheetOpen&&<SystemNavigationShade bottomInset=\{insets.bottom\} light=\{!!prefs.lightTheme\}/);assert.match(j,/isPrimary&&!keyboardOpen&&<NavigationTabs tabs=\{navigation\}/);assert.match(j,/NavigationBar.setStyle\(prefs.lightTheme\?'dark':'light'\)/);assert.match(j,/paddingTop:PAGE_CONTENT_TOP,paddingBottom:keyboardOpen\?24:\(isPrimary\?navHeight\+34:24\)\+insets.bottom/);assert.match(j,/edges=\{\['top','left','right'\]\}/);const panel=read('src/design/AlertPanel.tsx');assert.match(panel,/Platform.OS==='android'&&!viewport.visible&&<SystemNavigationShade bottomInset=\{insets.bottom\} light=\{light\}/);assert.match(panel,/navigationBarTranslucent/);
 assert.ok(j.indexOf('<PageTransition motion=')<j.indexOf('<KeyboardScroll ref={scroll}')&&j.indexOf('<PageTopBar title=')>j.indexOf('</KeyboardScroll></PullSurface></PageTransition>'));assert.equal((j.match(/<LiveBankPanel /g)||[]).length,1);assert.match(j,/isPrimary=primaryIds.includes\(section\)/);
});
test('navigation shade alpha composite erases a moving high-contrast background across the entire system inset, both themes',()=>{
 const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
 const blend=(color,alpha,under)=>color.map((v,i)=>Math.round(v*alpha+under[i]*(1-alpha)));
 for(const width of [320,480])for(const inset of [16,48])for(const light of [true,false])for(const navHeight of [64,90]){
  const {shade,stops}=shadeGeometry(inset,light,false,navHeight),system=nav.SystemNavigationShade({bottomInset:inset,light}).props.style;
  const h=shade.props.style.height,expected=rgb(system.backgroundColor);
  const keys=stops.map(s=>({offset:typeof s.props.offset==='string'?parseFloat(s.props.offset)/100:s.props.offset,alpha:s.props.stopOpacity}));
  assert.equal(h,navHeight+10+inset);assert.equal(keys[2].offset,(h-inset)/h);assert.equal(keys[2].alpha,1);assert.equal(keys[3].alpha,1);
  const alphaAt=y=>{const t=y/h;let i=keys.findIndex(k=>k.offset>=t);if(i<=0)return keys[0].alpha;const a=keys[i-1],b=keys[i];return a.alpha+(b.alpha-a.alpha)*(t-a.offset)/(b.offset-a.offset);};
  assert.equal(alphaAt(0),0);assert.ok(alphaAt((h-inset)/2)>0&&alphaAt((h-inset)/2)<1);
  for(const phase of [0,1])for(const x of [0,width/2,width-1])for(const y of [h-inset,h-inset/2,h-1]){
   const stripe=(Math.floor((x+y)/8)+phase)%2?[0,0,0]:[255,255,255],scrim=blend(expected,system.opacity,stripe);
   assert.notDeepEqual(scrim,expected);assert.deepEqual(blend(expected,alphaAt(y),scrim),expected); // fully opaque when visible
   assert.deepEqual(blend(expected,0,scrim),scrim); // hidden navbar: independent translucent system background
  }
 }
});
