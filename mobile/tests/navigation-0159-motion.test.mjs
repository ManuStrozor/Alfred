import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as geometry from '../src/design/carouselGeometry.ts';
import * as sync from '../src/design/carouselSync.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

function seam(initialSystem=false){
 const fibers=new Map(),events=[],resumes=[],calls=[],frames=new Map();
 let state,i=0,effects=[],system=initialSystem,currentContext=null,nextFrame=0;
 const different=(last,deps)=>!last||deps.some((v,j)=>v!==last.deps[j]);
 const React={createElement:(type,props,...children)=>({type,props:props??{},children}),
 createContext:()=>({Provider:'Provider'}),useContext:()=>currentContext,
 useState(initial){const n=i++,current=state;if(!(n in current))current[n]=typeof initial==='function'?initial():initial;return[current[n],v=>current[n]=typeof v==='function'?v(current[n]):v]},
 useRef(initial){const n=i++;return state[n]??(state[n]={current:initial})},
 useMemo(fn,deps){const n=i++;if(different(state[n],deps))state[n]={deps,value:fn()};return state[n].value;},
 useEffect(fn,deps){const n=i++,current=state,last=current[n];if(different(last,deps)){effects.push(()=>{last?.cleanup?.();current[n]={deps,cleanup:fn()}});}},
 useLayoutEffect(fn,deps){React.useEffect(fn,deps);}};
 const Animated={View:'AnimatedView',ScrollView:'AnimatedScrollView',Value:class{constructor(v){this.v=v}stopAnimation(){calls.push('stopValue')}setValue(v){calls.push(['value',v]);this.v=v}interpolate(config){return config}},timing(_,config){calls.push(['timing',config]);return {start(){calls.push('start')},stop(){calls.push('stopAnimation')}}},event:()=>()=>{}};
 const rn={Animated,Easing:{out:fn=>({kind:"out",curve:fn}),quad:"quad"},View:'View',ScrollView:'ScrollView',useWindowDimensions:()=>({fontScale:1}),AppState:{addEventListener:(name,fn)=>{assert.equal(name,'change');resumes.push(fn);return{remove(){resumes.splice(resumes.indexOf(fn),1)}}}},AccessibilityInfo:{isReduceMotionEnabled:async()=>system,addEventListener:(name,fn)=>{assert.equal(name,'reduceMotionChanged');events.push(fn);return{remove(){events.splice(events.indexOf(fn),1)}}}}};
 const load=(path,deps)=>{
  const code=ts.transpileModule(read(path),{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,module={exports:{}};
  new Function('require','exports','module','requestAnimationFrame','cancelAnimationFrame',code)(id=>deps[id]??assert.fail('unexpected import '+id),module.exports,module,fn=>{frames.set(++nextFrame,fn);return nextFrame},id=>frames.delete(id));
  return module.exports;
 };
 const mod=load('src/design/PageTransition.tsx',{react:React,'react-native':rn});
 const carousel=load('src/design/AccountCarousel.tsx',{react:React,'react-native':rn,'./nativeTheme':{View:'View',Text:'Text',Pressable:'Pressable',usePresentation:()=>({reduceMotion:false})},'./carouselGeometry':geometry,'./carouselSync':sync,'./PageTransition':mod});
 const render=(component,props,id=component,context=null)=>{
  if(!fibers.has(id))fibers.set(id,[]);
  state=fibers.get(id);i=0;currentContext=context;const tree=component(props);
  while(effects.length)effects.shift()();
  return tree;
 };
 const unmount=id=>{for(const entry of fibers.get(id)??[])entry?.cleanup?.();fibers.delete(id)};
 return {mod,carousel,render,unmount,calls,events,frames,flushFrame(){const pending=[...frames.values()];frames.clear();for(const fn of pending)fn()},system(v,emit=true){system=v;if(emit)for(const event of events)event(v);else for(const resume of resumes)resume('active')}};
}
const child={type:'PullSurface',props:{},children:[]};
const paint=(h,epoch,direction,reduceMotion=false)=>h.render(h.mod.PageTransition,{motion:{epoch,direction},reduceMotion,children:child});
const surface=tree=>tree.children[0].children[0];
const marker=tree=>surface(tree).children[1];
const timing=h=>h.calls.filter(c=>c[0]==='timing'&&c[1].duration===500);

test('incoming page waits for a new native layout and a frame, then animates one persistent content surface natively',()=>{
 const h=seam();let tree=paint(h,0,0);
 assert.equal(timing(h).length,0);assert.equal(surface(tree).children[0],child);assert.equal(marker(tree),false);
 tree=paint(h,1,1);
 assert.equal(timing(h).length,0);assert.equal(h.frames.size,0);
 assert.equal(surface(tree).children[0],child);assert.equal(surface(tree).children.length,2);
 const mark=marker(tree);assert.equal(mark.props.key,1);assert.equal(mark.props.collapsable,false);assert.equal(mark.props.pointerEvents,'none');assert.equal(mark.props.accessible,false);assert.equal(mark.props.importantForAccessibility,'no-hide-descendants');assert.equal(mark.props.style.position,'absolute');
 assert.deepEqual(surface(tree).props.style.transform[0].translateX.outputRange,[16,0]);assert.deepEqual(surface(tree).props.style.opacity.outputRange,[.55,1]);
 mark.props.onLayout();assert.equal(timing(h).length,0);assert.equal(h.frames.size,1);
 h.flushFrame();const config=timing(h)[0][1];assert.equal(config.duration,500);assert.deepEqual(config.easing,{kind:"out",curve:"quad"});assert.equal(config.useNativeDriver,true);assert.equal(config.isInteraction,false);assert.equal(config.toValue,1);
 paint(h,1,1);mark.props.onLayout();h.flushFrame();assert.equal(timing(h).length,1); // data/scroll re-render doesn't restart motion
});
test('real carousel defers page entrance until the selected slide body has actually been measured',()=>{
 const h=seam();paint(h,0,0);const tree=paint(h,1,1),gate=tree.props.value;
 const scopes=[{id:'one',name:'Compte A'},{id:'two',name:'Compte B'}],props={scopes,initialId:'two',renderPage:id=>({type:'Body',props:{id},children:[]})};
 const render=()=>h.render(h.carousel.AccountCarousel,props,'carousel',gate);
 let carousel=render();assert.equal(carousel.children[0],false); // width unknown, no slides
 marker(tree).props.onLayout();h.flushFrame();assert.equal(timing(h).length,0);
 carousel.props.onLayout({nativeEvent:{layout:{width:320}}});carousel=render();
 const slides=carousel.children[0].children[0].children[0];assert.equal(slides.length,2);
 assert.equal(slides[1].props.key,'two');assert.equal(slides[1].children[2].props.id,'two');
 slides[0].props.onLayout({nativeEvent:{layout:{height:120}}});render();h.flushFrame();
 assert.equal(timing(h).length,0); // fallback maximum/neighbor height does not mean the selected body is ready
 slides[1].props.onLayout({nativeEvent:{layout:{height:200}}});render();
 assert.equal(h.frames.size,1);assert.equal(timing(h).length,0);
 h.flushFrame();assert.equal(timing(h).length,1);
});
test('all deferred route bodies must settle; a child becoming unready again before the frame delays entrance',()=>{
 const h=seam();paint(h,0,0);const tree=paint(h,1,1),gate=tree.props.value;
 const ready=(id,value)=>h.render(h.mod.usePageContentReady,value,id,gate);
 ready('first',false);ready('second',false);marker(tree).props.onLayout();
 ready('first',true);h.flushFrame();assert.equal(timing(h).length,0);
 ready('second',true);assert.equal(h.frames.size,1);
 ready('first',false);h.flushFrame();assert.equal(timing(h).length,0);
 h.unmount('first');assert.equal(h.frames.size,1);h.flushFrame();assert.equal(timing(h).length,1);
});
test('rapid routes cancel prior motion, stale layout/frames cannot restart it, and reduced motion or keyboard skips it',()=>{
 const h=seam();paint(h,0,0);
 let tree=paint(h,1,1);marker(tree).props.onLayout();h.flushFrame();assert.equal(timing(h).length,1);
 const back=paint(h,2,-1);assert.ok(h.calls.includes('stopAnimation'));assert.deepEqual(surface(back).props.style.transform[0].translateX.outputRange,[-16,0]);marker(back).props.onLayout();assert.equal(h.frames.size,1);const queuedBack=[...h.frames.values()][0];
 tree=paint(h,3,1);assert.equal(h.frames.size,0);marker(back).props.onLayout();queuedBack();h.flushFrame();assert.equal(timing(h).length,1);
 marker(tree).props.onLayout();h.flushFrame();assert.equal(timing(h).length,2);
 paint(h,3,1,true);assert.deepEqual(h.calls.at(-1),['value',1]);paint(h,4,1,true);assert.equal(timing(h).length,2);paint(h,4,1,false);assert.equal(timing(h).length,2);
 tree=paint(h,5,-1);marker(tree).props.onLayout();assert.equal(h.frames.size,1);
 paint(h,5,-1,true);assert.equal(h.frames.size,0);h.flushFrame();assert.equal(timing(h).length,2);
 assert.match(read('JalonDeux.tsx'),/<PageTransition motion=\{pageMotion\} reduceMotion=\{reduceNavigationMotion\|\|keyboardOpen\}/);
});
test('system motion preference starts conservative and follows native preference without modifying app preference',async()=>{
 const h=seam(false),paint=(local=false)=>h.render(h.mod.usePageReducedMotion,local);
 assert.equal(paint(),true);await Promise.resolve();assert.equal(paint(),false);assert.equal(paint(true),true);h.system(true);assert.equal(paint(),true);h.system(false);assert.equal(paint(),false);h.system(true,false);await Promise.resolve();assert.equal(paint(),true);
});
