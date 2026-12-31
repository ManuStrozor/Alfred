import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
function seam(initialSystem=false){
 const state=[],effects=[],events=[],resumes=[],calls=[];let i=0,tree,system=initialSystem;
 const React={createElement:(type,props,...children)=>({type,props:props??{},children}),
 useState(initial){const n=i++;if(!(n in state))state[n]=initial;return[state[n],v=>state[n]=v]},
 useRef(initial){const n=i++;return state[n]??(state[n]={current:initial})},
 useEffect(fn,deps){const n=i++,last=state[n];if(!last||deps.some((v,j)=>v!==last.deps[j])){effects.push(()=>{last?.cleanup?.();state[n]={deps,cleanup:fn()}});}},
 useLayoutEffect(fn,deps){React.useEffect(fn,deps);}};
 const Animated={View:'AnimatedView',Value:class{constructor(v){this.v=v}stopAnimation(){calls.push('stopValue')}setValue(v){calls.push(['value',v]);this.v=v}interpolate(config){return config}},timing(_,config){calls.push(['timing',config]);return {start(){calls.push('start')},stop(){calls.push('stopAnimation')}}}};
 const code=ts.transpileModule(read('src/design/PageTransition.tsx'),{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,module={exports:{}};
 const deps={react:React,'react-native':{Animated,Easing:{out:fn=>fn,cubic:()=>{}},View:'View',AppState:{addEventListener:(name,fn)=>{assert.equal(name,'change');resumes.push(fn);return{remove(){resumes.splice(resumes.indexOf(fn),1)}}}},AccessibilityInfo:{isReduceMotionEnabled:async()=>system,addEventListener:(name,fn)=>{assert.equal(name,'reduceMotionChanged');events.push(fn);return{remove(){events.splice(events.indexOf(fn),1)}}}}}};
 new Function('require','exports','module',code)(id=>deps[id],module.exports,module);
 const render=(component,props)=>{i=0;tree=component(props);while(effects.length)effects.shift()();return tree;};
 return {mod:module.exports,render,calls,events,system(v,emit=true){system=v;if(emit)for(const event of events)event(v);else for(const resume of resumes)resume('active')}};
}
test('real PageTransition animates only one persistent content surface, direction/duration and rapid routes use native transform/opacity',()=>{
 const h=seam(),child={type:'PullSurface',props:{},children:[]},paint=(epoch,direction,reduceMotion=false)=>h.render(h.mod.PageTransition,{motion:{epoch,direction},reduceMotion,children:child});
 let tree=paint(0,0);assert.equal(h.calls.filter(c=>c[0]==='timing').length,0);assert.equal(tree.children[0].children[0],child);
 tree=paint(1,1);let config=h.calls.find(c=>c[0]==='timing')[1];assert.equal(config.duration,220);assert.equal(config.useNativeDriver,true);assert.equal(config.isInteraction,false);assert.equal(config.toValue,1);
 assert.deepEqual(tree.children[0].props.style.transform[0].translateX.outputRange,[16,0]);assert.deepEqual(tree.children[0].props.style.opacity.outputRange,[.55,1]);assert.equal(tree.children[0].children.length,1);assert.equal(tree.children[0].children[0],child);
 tree=paint(2,-1);assert.ok(h.calls.includes('stopAnimation'));assert.deepEqual(tree.children[0].props.style.transform[0].translateX.outputRange,[-16,0]);assert.equal(h.calls.filter(c=>c[0]==='timing').length,2);
 paint(2,-1);assert.equal(h.calls.filter(c=>c[0]==='timing').length,2); // data/scroll re-render doesn't restart motion
 paint(2,-1,true);assert.deepEqual(h.calls.at(-1),['value',1]);paint(3,1,true);assert.equal(h.calls.filter(c=>c[0]==='timing').length,2);paint(3,1,false);assert.equal(h.calls.filter(c=>c[0]==='timing').length,2);
});
test('system motion preference starts conservative and follows native preference without modifying app preference',async()=>{
 const h=seam(false),paint=(local=false)=>h.render(h.mod.usePageReducedMotion,local);
 assert.equal(paint(),true);await Promise.resolve();assert.equal(paint(),false);assert.equal(paint(true),true);h.system(true);assert.equal(paint(),true);h.system(false);assert.equal(paint(),false);h.system(true,false);await Promise.resolve();assert.equal(paint(),true);
});
