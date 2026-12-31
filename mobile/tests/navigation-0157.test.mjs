import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as navigation from '../src/design/navigationVisibility.ts';
import {routeScope} from '../src/design/uiProfile.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const React={createElement:(type,props,...children)=>({type,props:props??{},children}),useRef:initial=>({current:initial}),useEffect(){}};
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
test('menu is an independently floating dark circle on both themes, with no empty Budget header or opaque strip',()=>{
 for(const light of [false,true]){
  const components=comp('src/design/components.tsx',{react:React,'react-native':{StyleSheet:{create:x=>x},Switch:'Switch'},'./nativeTheme':{...baseTheme,usePresentation:()=>({light})},'./cardSurface':{cardSurface:{}},'./PocketIcons':{Icon:'Icon'}});
  let called=0;const menu=()=>called++,home=components.PageHeader({}),analyse=components.PageHeader({title:'Analyse',inScroll:true}),settings=components.PageHeader({title:'Paramètres'});
  assert.equal(home,null);assert.equal(analyse.children[0],'Analyse');assert.equal(analyse.props.style.backgroundColor,undefined);assert.equal(settings.props.style.paddingRight,16);assert.ok(analyse.props.style.paddingRight>=48);
  const button=components.FloatingMenuButton({run:menu,topInset:26,rightInset:12});assert.equal(button.type,'Pressable');assert.equal(button.props.accessibilityRole,'button');assert.equal(button.props.accessibilityLabel,'Ouvrir le menu');
  const st=button.props.style;assert.equal(st.width,48);assert.equal(st.height,48);assert.equal(st.borderRadius,24);assert.equal(st.position,'absolute');assert.equal(st.top,32);assert.equal(st.right,28);assert.equal(st.backgroundColor,'#252638');assert.equal(first(button,'Icon').props.name,'menu');button.props.onPress();assert.equal(called,1);
 }
});
test('actual screen route callbacks restore the originating tab and account from menu and subpage',()=>{
 const j=read('JalonDeux.tsx'),code=ts.transpileModule(j.slice(j.indexOf('  const showRoute='),j.indexOf('  useEffect(()=>{const sub=BackHandler')), {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 for(const origin of ['home','pockets','forecast']){
  let section=origin,selected='account-A',closed=0,revealed=0;const stack={current:[]},scroll={current:{scrollTo:opts=>assert.deepEqual(opts,{y:0,animated:false})}},navigationVisibility={reveal:()=>revealed++};
  const get=()=>new Function('section','selected','stack','navigationVisibility','setSection','setSelected','setAccountSheetId','scroll','routeScope',code+'\nreturn {navigate,tabTo,back};')(section,selected,stack,navigationVisibility,v=>section=v,v=>selected=v,v=>{assert.equal(v,null);closed++},scroll,routeScope);
  get().navigate('menu');assert.deepEqual(stack.current,[{section:origin,selected:'account-A'}]);assert.equal(section,'menu');
  get().navigate('settings','account-B');assert.equal(section,'settings');assert.equal(selected,'account-B');
  get().back();assert.equal(section,'menu');assert.equal(selected,'account-A');
  get().back();assert.equal(section,origin);assert.equal(selected,'account-A');assert.equal(stack.current.length,0);
  get().navigate('menu');get().tabTo('pockets');assert.equal(section,'pockets');assert.equal(stack.current.length,0);assert.equal(revealed,closed);
 }
 assert.match(j,/<PageHeader title=\{section==='home'\?undefined:currentTitle\} inScroll/);assert.match(j,/isPrimary&&!keyboardOpen&&!sheetOpen&&<FloatingMenuButton topInset=\{insets.top\} rightInset=\{insets.right\} run=\{\(\)=>navigate\('menu'\)\}/);
 assert.match(j,/if\(keyboardOpen\|\|section==='home'&&!stack.current.length\)return false;back\(\);return true/);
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
 const j=read('JalonDeux.tsx');assert.match(j,/Platform.OS==='android'&&!keyboardOpen&&!sheetOpen&&<SystemNavigationShade bottomInset=\{insets.bottom\} light=\{!!prefs.lightTheme\}/);assert.match(j,/!keyboardOpen&&<NavigationTabs tabs=\{navigation\}/);assert.match(j,/NavigationBar.setStyle\(prefs.lightTheme\?'dark':'light'\)/);assert.match(j,/paddingBottom:keyboardOpen\?24:navHeight\+34\+insets.bottom/);assert.match(j,/edges=\{\['top','left','right'\]\}/);const panel=read('src/design/AlertPanel.tsx');assert.match(panel,/Platform.OS==='android'&&!viewport.visible&&<SystemNavigationShade bottomInset=\{insets.bottom\} light=\{light\}/);assert.match(panel,/navigationBarTranslucent/);
 assert.ok(j.indexOf('<KeyboardScroll ref={scroll}')<j.indexOf('<PageHeader title={section')&&j.indexOf('<FloatingMenuButton topInset=')>j.indexOf('</KeyboardScroll></PullSurface>'));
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
