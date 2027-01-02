import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as catalog from '../src/design/bankCatalog.ts';
const source=readFileSync(new URL('../LiveBankPanel.tsx',import.meta.url),'utf8');
// Execute the actual grid function with a React/FlatList seam, rather than a
// second implementation of its render logic. Native list windowing is RN's
// own contract; the seam proves we give it all the rows and do not eagerly
// materialize individual image components outside renderItem.
function gridHarness(){
 const jsx=(type,props,...children)=>({type,props:props??{},children});
 let state=[],cursor=0,width=400,fontScale=1,itemsCreated=0;const commands=[];
 const React={createElement(type,props,...children){if(type==='Logo')itemsCreated++;return jsx(type,props,...children)}};
 const hooks={useState(initial){const i=cursor++;if(!(i in state))state[i]=initial;return [state[i],v=>{state[i]=typeof v==='function'?v(state[i]):v;}];},useRef(initial){const i=cursor++;if(!(i in state))state[i]={current:initial};return state[i];},useMemo:fn=>fn(),useCallback:fn=>fn,useWindowDimensions:()=>({width,height:830,fontScale})};
 const segment=source.slice(source.indexOf('const catalogKey='),source.indexOf('export type LocalAccess'));
 const compiled=ts.transpileModule(segment,{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.CommonJS}}).outputText;
 const scope={React,...hooks,...catalog,View:'View',FlatList:'FlatList',SearchField:'SearchField',EmptyState:'EmptyState',Pressable:'Pressable',Logo:'Logo',Text:'Text'};
 const Grid=new Function(...Object.keys(scope),compiled+';return BankCatalogGrid;')(...Object.values(scope));
 return {render(props){cursor=0;const node=Grid(props);node.props.ref.current={scrollToOffset:v=>commands.push(v)};return node;},commands,get count(){return itemsCreated;},dimensions(w,f){width=w;fontScale=f;}};
}
const fixture=Array.from({length:1000},(_,i)=>({name:`Banque ${String(i+1).padStart(4,'0')}`,logo:`https://enablebanking.com/brands/FR/test-${i+1}/`}));
test('native bank grid mounts no eager logo tiles for a thousand results, virtualizes rows and can select the last bank',()=>{
 const h=gridHarness(),selected=[],props={banks:fixture,connections:[{institution:fixture[0].name}],disabled:false,onSelect:n=>selected.push(n)};
 const list=h.render(props);assert.equal(list.type,'FlatList');assert.equal(list.props.data.length,999);assert.equal(list.props.data.at(-1),fixture.at(-1));assert.equal(list.props.numColumns,4);assert.equal(h.count,0);
 const initial=list.props.initialNumToRender*list.props.numColumns;
 assert.equal(initial,16);assert.equal(list.props.maxToRenderPerBatch,2);assert.equal(list.props.windowSize,3);assert.equal(list.props.keyboardShouldPersistTaps,'handled');assert.equal(list.props.style.maxHeight,830);
 const first=list.props.data.slice(0,initial).map((item,index)=>list.props.renderItem({item,index}));assert.equal(h.count,16);assert.equal(first.length,16);
 const last=list.props.renderItem({item:list.props.data.at(-1),index:list.props.data.length-1});assert.equal(last.props.accessibilityLabel,fixture.at(-1).name);last.props.onPress();assert.deepEqual(selected,[fixture.at(-1).name]);assert.equal(h.count,17);
});
test('fast search filters locally without a result cap, resets scroll and preserves exact names on changes and resize',()=>{
 const h=gridHarness(),props={banks:fixture,connections:[],disabled:false,onSelect:()=>{}};
 let list=h.render(props);const search=list.props.ListHeaderComponent.props.set;
 search('Banque 09');search('BANQUE 099');list=h.render(props);assert.equal(list.props.data.length,10);assert.ok(list.props.data.every(b=>b.name.startsWith('Banque 099')));
 assert.deepEqual(h.commands,[{offset:0,animated:false},{offset:0,animated:false}]);assert.equal(list.props.ListHeaderComponent.props.value,'BANQUE 099');
 h.dimensions(250,2);list=h.render(props);assert.equal(list.props.numColumns,1);assert.equal(list.props.columnWrapperStyle,undefined);assert.equal(list.props.data.length,10);assert.equal(list.props.ListHeaderComponent.props.value,'BANQUE 099');
 list.props.ListHeaderComponent.props.set('inconnue');list=h.render(props);assert.equal(list.props.data.length,0);assert.equal(list.props.ListEmptyComponent.type,'EmptyState');
 list.props.ListHeaderComponent.props.set('');list=h.render(props);assert.equal(list.props.data.length,1000);assert.equal(h.count,0);
});

test('catalogue keeps full regional names without truncation or mini-cards, even with repeated or missing logos',()=>{
 const h=gridHarness(),selected=[],same='https://enablebanking.com/brands/FR/Same/';
 const banks=[{name:'Crédit Agricole Alpes Provence',logo:same},{name:'Crédit Agricole Atlantique Vendée',logo:same},{name:'Banque sans logo',logo:null}];
 const list=h.render({banks,connections:[],disabled:false,onSelect:n=>selected.push(n)});
 for(const [index,bank] of banks.entries()){const tile=list.props.renderItem({item:bank,index});const [logo,label]=tile.children;assert.equal(logo.props.value,bank.logo);assert.equal(label.type,'Text');assert.equal(label.children[0],bank.name);assert.equal(label.props.style.fontSize,10);assert.equal(label.props.numberOfLines,undefined);assert.equal(tile.props.style.backgroundColor,undefined);assert.equal(tile.props.style.borderRadius,undefined);assert.equal(tile.props.accessibilityLabel,bank.name);tile.props.onPress();}
 assert.deepEqual(selected,banks.map(b=>b.name));assert.equal(h.count,3);
});
