import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as ring from '../src/design/chartRing.ts';
import * as motion from '../src/design/ringTransition.ts';
import * as money from '../src/domain/money.ts';
import * as pockets from '../src/design/pocketAppearance.ts';

const arcs=(values,total=values.reduce((a,b)=>a+b.amount,0))=>ring.ringSegments(values,total,87,9,5);
const root=[{id:'needs',amount:500,color:'#00bcd4'},{id:'save',amount:499,color:'#02cf88'},{id:'tiny',amount:1,color:'#f9a825'}];
const details=[{id:'rent',amount:400,color:'#d946ef'},{id:'water',amount:60,color:'#2196f3'},{id:'power',amount:40,color:'#ff7800'}];
const centerA={label:'Reste disponible',amount:-100,caption:'Déficit',back:false},centerB={label:'Besoins',amount:500,caption:'Pochettes',back:true};
const checkGeometry=xs=>{
 let end=0;
 for(const x of xs){assert.ok(Number.isFinite(x.length)&&x.width>0&&x.length>0&&x.start>=end-1e-8);
  assert.ok(x.start+x.span<=x.circumference+1e-8);
  if(!x.full)assert.ok(x.length+x.width<=x.span+1e-8);
  end=x.start+x.span;
 }
};
test('morph endpoints preserve exact static arcs, ordered bounds and rounded cap allowance throughout',()=>{
 const a=arcs(root),b=arcs(details);
 assert.deepEqual(motion.morphRing(a,b,0),a);assert.deepEqual(motion.morphRing(a,b,1),b);
 const mid=motion.morphRing(a,b,.5);assert.equal(mid[0].span,(a[0].span+b[0].span)/2);
 assert.notEqual(mid[0].color,a[0].color);assert.notEqual(mid[0].color,b[0].color);
 assert.equal(motion.ringColor('#000','#ffffff',.5),'#808080');
 for(let i=0;i<=100;i++){checkGeometry(motion.morphRing(a,b,i/100));checkGeometry(motion.morphRing(b,a,i/100));}
});
test('empty, full circle, negative and tiny arcs remain safe through transitions both ways',()=>{
 const sets=[arcs(root),arcs([{id:'full',amount:1,color:'#000000'}]),arcs([{id:'neg',amount:-20,color:'#ff0000'}],-20),arcs([{id:'tiny',amount:1,color:'#111111'},{id:'r',amount:99999,color:'#222222'}])];
 for(const a of sets)for(const b of sets)for(let i=0;i<=20;i++)checkGeometry(motion.morphRing(a,b,i/20));
 assert.ok(sets[1][0].full);assert.deepEqual(sets[2],[]);
 const empty=motion.staticRing([],centerA),full=motion.staticRing(sets[1],centerB);
 assert.equal(motion.ringFrame(empty,full,.5).trackOpacity,.5);
});
test('centre fade only shows exact source/destination amount; reverse starts at painted geometry',()=>{
 const a=motion.staticRing(arcs(root),centerA),b=motion.staticRing(arcs(details),centerB);
 assert.equal(motion.RING_TRANSITION_MS,520);
 for(let i=0;i<100;i++){const f=motion.ringFrame(a,b,i/100);assert.ok(f.running);assert.ok([centerA.amount,centerB.amount].includes(f.centre.amount));assert.ok(f.opacity>=0&&f.opacity<=1);}
 assert.equal(motion.ringFrame(a,b,.5).opacity,0);
 const interrupted=motion.ringFrame(a,b,.33),reverse=motion.ringFrame(interrupted,a,0);
 assert.deepEqual(reverse.arcs,interrupted.arcs);assert.equal(reverse.opacity,interrupted.opacity);
 assert.deepEqual(motion.ringFrame(interrupted,a,1),a);
 assert.equal(motion.shouldAnimateRing('root','needs',false),true);assert.equal(motion.shouldAnimateRing('root','root',false),false);assert.equal(motion.shouldAnimateRing('needs','root',true),false);assert.equal(motion.shouldAnimateRing(undefined,'root',false),false);
});

// This is the actual ChartRing/RingLegendTransition entry point with a
// deterministic React/RAF/native-animation seam. Android drawing/FPS itself
// needs native device QA; no financial or network data is used.
const raw=readFileSync(new URL('../src/design/Charts.tsx',import.meta.url),'utf8');
const compiled=ts.transpileModule(raw,{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
function harness(name,initial,systemReduced=false){
 const state=[],effects=[],raf=new Map(),timeline=[],nativeAnimations=[],listeners=[];let i=0,seq=0,tree,props=initial;
 const eq=(a,b)=>a&&b&&a.length===b.length&&a.every((v,j)=>Object.is(v,b[j]));
 const effect=(fn,deps)=>{const n=i++,last=state[n];if(!last||!eq(last.deps,deps)){effects.push(()=>{last?.cleanup?.();state[n]={deps,cleanup:fn()}})}};
 const React={createElement(type,props,...children){return {type,props:props??{},children};},useState(v){const n=i++;if(!(n in state))state[n]=v;return [state[n],x=>{state[n]=typeof x==='function'?x(state[n]):x}]},useRef(v){const n=i++;return state[n]??(state[n]={current:v})},useMemo(fn,deps){const n=i++,last=state[n];if(!last||!eq(last.deps,deps))state[n]={deps,value:fn()};return state[n].value},useEffect:effect,useLayoutEffect:effect};
 class Value {constructor(v){this.value=v}setValue(v){this.value=v}stopAnimation(){}}
 const Animated={Value,View:'AnimatedView',timing(value,config){return {start(cb){nativeAnimations.push({value,config,cb})}}}};
 const Access={addEventListener(_,cb){listeners.push(cb);return{remove(){}}},isReduceMotionEnabled:async()=>systemReduced};
 const mod={exports:{}},deps={react:React,'react-native':{StyleSheet:{create:x=>x},AccessibilityInfo:Access,Animated,Easing:{quad:x=>x,inOut:x=>x}},'react-native-svg':{__esModule:true,default:'Svg',Circle:'Circle',Line:'Line',Path:'Path'},'./nativeTheme':{View:'View',Text:'Text',Pressable:'Pressable',usePresentation:()=>({reduceMotion:false})},'./chartRing':ring,'./ringTransition':motion,'./pocketAppearance':pockets,'../domain/money':money};
 new Function('require','exports','module','requestAnimationFrame','cancelAnimationFrame',compiled)(id=>{assert.ok(id in deps,id);return deps[id]},mod.exports,mod,cb=>{raf.set(++seq,cb);return seq},id=>raf.delete(id));
 function render(){i=0;tree=mod.exports[name](props);while(effects.length)effects.shift()();return tree;}
 function nodes(n=tree){if(Array.isArray(n))return n.flatMap(nodes);return n&&typeof n==='object'?[n,...nodes(n.children)]:[]}
 function step(t){const callbacks=[...raf.values()];raf.clear();callbacks.forEach(cb=>cb(t));render();timeline.push(nodes().filter(n=>n.type==='Circle').map(n=>n.props));}
 async function mount(){render();await new Promise(r=>setImmediate(r));render();render()}
 function update(p){props={...props,...p};render();render()}
 function nativeFinish(){const a=nativeAnimations.shift();assert.ok(a);assert.ok(a.config.useNativeDriver);a.value.setValue(a.config.toValue);a.cb({finished:true});render();render()}
 return {render,update,mount,step,raf,nodes,timeline,nativeAnimations,nativeFinish,system(v){listeners.forEach(cb=>cb(v));render();render()}};
}
test('real ChartRing entry animates only drilldown, blocks arc taps until settled, centre reverses midflight',async()=>{
 const selected=[],back=[];
 const common={slices:root,total:1000,label:centerA.label,amount:centerA.amount,caption:centerA.caption,background:'#343447',transitionKey:'root',onSlice:id=>selected.push(id)};
 const h=harness('ChartRing',common);
 await h.mount();assert.equal(h.raf.size,0);
 const layout=h.nodes().find(n=>n.props.onLayout);layout.props.onLayout({nativeEvent:{layout:{width:200}}});h.render();
 const tap=(x,y)=>h.nodes().find(n=>n.type==='Pressable'&&n.props.accessible===false).props.onPress({nativeEvent:{locationX:x,locationY:y}});
 tap(187,100);assert.deepEqual(selected,['needs']);
 h.update({slices:details,total:500,label:centerB.label,amount:centerB.amount,caption:centerB.caption,onBack:()=>back.push('back'),transitionKey:'needs'});
 assert.equal(h.raf.size,1);tap(187,100);assert.equal(selected.length,1);
 h.step(0);h.step(130);h.step(260);assert.notDeepEqual(h.timeline[0],h.timeline[1]);
 assert.ok(h.nodes().some(n=>n.props.importantForAccessibility==='no-hide-descendants'));
 tap(100,100);assert.deepEqual(back,['back']);h.update({...common,onBack:undefined});assert.equal(h.raf.size,1);
 h.step(300);h.step(560);h.step(820);assert.equal(h.raf.size,0);
 tap(187,100);assert.deepEqual(selected,['needs','needs']);
 h.update({slices:[{...root[0],amount:800},root[1]],total:1299});assert.equal(h.raf.size,0);
 h.system(true);h.update({slices:details,total:500,transitionKey:'needs'});assert.equal(h.raf.size,0);
});
test('legend entry fades old→new with native opacity, disables old actions and scrubs on reduced motion',async()=>{
 const h=harness('RingLegendTransition',{transitionKey:'root',children:'exact root'});
 await h.mount();assert.equal(h.nativeAnimations.length,0);
 h.update({transitionKey:'needs',children:'exact detail'});
 let n=h.nodes().find(n=>n.type==='AnimatedView');assert.equal(n.props.pointerEvents,'none');assert.equal(n.children[0],'exact root');
 h.nativeFinish();n=h.nodes().find(n=>n.type==='AnimatedView');assert.equal(n.props.pointerEvents,'none');assert.equal(n.children[0],'exact detail');
 h.nativeFinish();assert.equal(h.nodes().find(n=>n.type==='AnimatedView').props.pointerEvents,'auto');
 h.update({children:'updated data'});assert.equal(h.nativeAnimations.length,0);
 h.system(true);h.update({transitionKey:'root',children:'root changed'});n=h.nodes().find(n=>n.type==='AnimatedView');assert.equal(n.props.pointerEvents,'auto');assert.equal(n.children[0],'root changed');
});
test('legend rapid reversal invalidates previous native callback; only current-level rows become interactive',async()=>{
 const h=harness('RingLegendTransition',{transitionKey:'root',children:'root original'});await h.mount();
 h.update({transitionKey:'needs',children:'detail stale'});
 h.update({transitionKey:'root',children:'root current'});
 assert.equal(h.nativeAnimations.length,2);
 // Detached native completion from the superseded effect must be ignored.
 h.nativeFinish();let n=h.nodes().find(n=>n.type==='AnimatedView');
 assert.equal(n.children[0],'root current');assert.equal(n.props.pointerEvents,'none');assert.equal(h.nativeAnimations.length,1);
 h.nativeFinish();n=h.nodes().find(n=>n.type==='AnimatedView');assert.equal(n.children[0],'root current');assert.equal(n.props.pointerEvents,'auto');
});

test('root center and accessible button activate the breakdown; deeper center is still exclusively back',async()=>{
 const calls=[];
 const common={slices:root,total:1000,label:centerA.label,amount:centerA.amount,caption:centerA.caption,background:'#343447',transitionKey:'root',onSlice:id=>calls.push(id),onCenter:()=>calls.push('details')};
 const h=harness('ChartRing',common);await h.mount();h.nodes().find(n=>n.props.onLayout).props.onLayout({nativeEvent:{layout:{width:200}}});h.render();
 const tap=(x,y)=>h.nodes().find(n=>n.type==='Pressable'&&n.props.accessible===false).props.onPress({nativeEvent:{locationX:x,locationY:y}});
 const action=()=>h.nodes().find(n=>n.props.accessibilityRole==='button');
 assert.match(action().props.accessibilityLabel,/Détail du reste disponible/);action().props.onPress();tap(100,100);assert.deepEqual(calls,['details','details']);
 h.update({slices:details,total:500,label:centerB.label,amount:centerB.amount,caption:centerB.caption,onBack:()=>calls.push('back'),transitionKey:'needs'});
 assert.equal(action().props.accessibilityLabel,'Revenir au niveau précédent');action().props.onPress();tap(100,100);assert.deepEqual(calls,['details','details','back','back']);
 h.update({...common,onBack:undefined});assert.equal(action(),undefined);tap(100,100);assert.deepEqual(calls,['details','details','back','back']);
 h.step(0);h.step(260);h.step(520);assert.ok(action());tap(100,100);assert.equal(calls.at(-1),'details');
});
