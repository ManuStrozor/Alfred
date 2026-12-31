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
 const picked=[],props={tabs,active:'pockets',hideLabels:false,light:false,bottom:24,renderIcon:(id,selected)=>NavIcon({id,color:selected?'selected':'unselected'}),onPick:id=>picked.push(id),onHeight(){},reduceMotion:true};
 const tree=nav.NavigationTabs(props),items=all(tree,'Pressable');assert.equal(items.length,3);assert.ok(items.every(t=>t.props.style.flex===1&&t.props.style.minHeight>=44&&t.props.accessibilityRole==='tab'));assert.deepEqual(items.map(x=>x.props.accessibilityState.selected),[false,true,false]);assert.equal(first(items[1],'Icon').props.color,'selected');items[2].props.onPress();assert.deepEqual(picked,['forecast']);
 assert.equal(all(tree,'Text').length,3);const inMenu=nav.NavigationTabs({...props,active:'menu',hideLabels:true});assert.deepEqual(all(inMenu,'Pressable').map(x=>x.props.accessibilityState.selected),[false,false,false]);assert.equal(all(inMenu,'Text').length,0);assert.deepEqual(all(inMenu,'Pressable').map(x=>x.props.accessibilityLabel),['Budget','Pochettes','Analyse']);
});
test('menu header is a separate accessible action; Budget has no redundant title',()=>{
 const components=comp('src/design/components.tsx',{react:React,'react-native':{StyleSheet:{create:x=>x},Switch:'Switch'},'./nativeTheme':{...baseTheme,usePresentation:()=>({light:false})},'./cardSurface':{cardSurface:{}},'./PocketIcons':{Icon:'Icon'}});
 let called=0;const menu=()=>called++,home=components.PageHeader({onMenu:menu}),analyse=components.PageHeader({title:'Analyse',onMenu:menu}),settings=components.PageHeader({title:'Paramètres'});
 assert.equal(all(home,'Text').length,0);assert.equal(first(analyse,'Text').children[0],'Analyse');assert.ok(!flatten(settings).some(n=>n.type===components.IconAction));
 const action=flatten(home).find(n=>n.type===components.IconAction);assert.equal(action.props.icon,'menu');
 const button=components.IconAction(action.props);assert.equal(button.props.accessibilityRole,'button');assert.equal(button.props.accessibilityLabel,'Ouvrir le menu');assert.ok(button.props.style[0].width>=44);button.props.onPress();assert.equal(called,1);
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
 assert.match(j,/<PageHeader title=\{section==='home'\?undefined:currentTitle\} onMenu=\{tabs.some\(tab=>tab.id===section\)\?\(\)=>navigate\('menu'\):undefined\}/);
 assert.match(j,/if\(keyboardOpen\|\|section==='home'&&!stack.current.length\)return false;back\(\);return true/);
});
test('system bottom inset is shaded progressively without intercepting touch or exposing an accessibility element',()=>{
 assert.equal(nav.SystemNavigationShade({bottomInset:0,light:false}),null);assert.equal(nav.SystemNavigationShade({bottomInset:NaN,light:false}),null);
 for(const inset of [16,48])for(const light of [false,true]){
  const shade=nav.SystemNavigationShade({bottomInset:inset,light}),stops=all(shade,'Stop');assert.equal(shade.props.pointerEvents,'none');assert.equal(shade.props.importantForAccessibility,'no-hide-descendants');assert.equal(shade.props.style.height,inset+18);assert.equal(shade.props.style.bottom,0);assert.equal(first(shade,'Svg').props.height,inset+18);assert.equal(first(shade,'Rect').props.fill,'url(#systemNavigationShade)');assert.equal(stops[0].props.stopOpacity,0);assert.equal(stops[1].props.offset,18/(inset+18));assert.ok(stops[2].props.stopOpacity>stops[1].props.stopOpacity);assert.ok(stops[2].props.stopOpacity<.5);assert.equal(stops[2].props.stopColor,light?'#334155':'#000000');
 }
});
test('floating shade shares native hide animation, independent system shade stays only behind Android nav without keyboard',()=>{
 const tree=nav.NavigationTabs({tabs:primary().tabs,active:'home',hideLabels:false,light:false,bottom:26,renderIcon:()=>null,onPick(){},onHeight(){},hidden:true,height:64,reduceMotion:true});
 assert.equal(tree.props.pointerEvents,'none');assert.equal(tree.props.accessibilityElementsHidden,true);assert.deepEqual(tree.props.style.transform[0].translateY.outputRange,[0,102]);
 const child=tree.children[0],shade=child.type(child.props);assert.equal(shade.props.pointerEvents,'none');assert.equal(shade.props.importantForAccessibility,'no-hide-descendants');assert.equal(first(shade,'Rect').props.fill,'url(#floatingNavigationShade)');assert.equal(all(shade,'Stop').at(-1).props.stopOpacity,0);assert.ok(shade.props.style.bottom<0);
 const j=read('JalonDeux.tsx');assert.match(j,/Platform.OS==='android'&&!keyboardOpen&&!sheetOpen&&<SystemNavigationShade bottomInset=\{insets.bottom\} light=\{!!prefs.lightTheme\}/);assert.match(j,/!keyboardOpen&&<NavigationTabs tabs=\{navigation\}/);assert.match(j,/NavigationBar.setStyle\(prefs.lightTheme\?'dark':'light'\)/);assert.match(j,/paddingBottom:keyboardOpen\?24:navHeight\+34\+insets.bottom/);assert.match(j,/edges=\{\['top','left','right'\]\}/);const panel=read('src/design/AlertPanel.tsx');assert.match(panel,/Platform.OS==='android'&&!viewport.visible&&<SystemNavigationShade bottomInset=\{insets.bottom\} light=\{light\}/);assert.match(panel,/navigationBarTranslucent/);
});
