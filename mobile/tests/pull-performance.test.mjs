import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('finger movement renders on native UI thread and only an armed release emits a bridge event',()=>{
 const surface=read('native/pull/AlfredPullPackage.java'),screen=read('JalonDeux.tsx');
 const move=surface.slice(surface.indexOf('if(action==MotionEvent.ACTION_MOVE)'),surface.indexOf('} else if(action==MotionEvent.ACTION_POINTER_DOWN)'));
 assert.match(move,/showTrace\(dy,density\)/);
 assert.doesNotMatch(move,/emitRelease|dispatchEvent/);
 assert.equal((surface.match(/dispatcher\.dispatchEvent\(/g)||[]).length,1);
 assert.match(surface,/if\(armed\)\{[\s\S]*?emitRelease\(dy\)/);
 assert.doesNotMatch(screen,/setPullProgress|\[pullProgress/);
 assert.match(screen,/pullEpoch=\{pullEpoch\}/);
});
test('native trace is an overlay, uses reusable measured geometry, does not move scroll content',()=>{
 const surface=read('native/pull/AlfredPullPackage.java'),trace=read('native/pull/PullTrace.java');
 assert.match(surface,/host\.getOverlay\(\)\.add\(trace\)/);
 assert.match(surface,/traceHost\.getOverlay\(\)\.remove\(trace\)/);
 assert.doesNotMatch(surface,/requestLayout\(|setTranslationY\(/);
 assert.match(trace,/markMeasure\.getSegment\(0f,markMeasure\.getLength\(\)\*p,markTrace,true\)/);
 assert.match(trace,/shieldMeasure\.getSegment\(0f,shieldMeasure\.getLength\(\)\*p,shieldTrace,true\)/);
 assert.match(trace,/PullGesture\.displacement\(distance\)/);
});
test('grey trace hands off only at bank decision; cooldown, cancelled pull and screen detach clear it',()=>{
 const surface=read('native/pull/AlfredPullPackage.java'),screen=read('JalonDeux.tsx'),loader=read('src/design/PullLoader.tsx');
 assert.match(surface,/awaitingDecision=true;showTrace\(dy,density\)/);
 assert.match(surface,/if\(awaitingDecision\)\{awaitingDecision=false;clearTrace\(\);\}/);
 assert.match(surface,/else clearTrace\(\);[\s\S]*NativeGestureUtil\.notifyNativeGestureEnded/);
 assert.match(surface,/onDetachedFromWindow\(\)\{\s*clearTrace\(\)/);
 assert.match(screen,/sync\(\(\)=>settlePull\(true\)\)/);
 assert.match(screen,/finally\{pullInFlight\.current=false;settlePull\(false\);\}/);
 assert.match(screen,/accessibilityActions=\{\[\{name:"refresh"/);
 assert.match(loader,/if\(!loading\)return null/);
 assert.match(loader,/FeGaussianBlur/);
});
