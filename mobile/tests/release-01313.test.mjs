import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createSheetMotion,SHEET_NATIVE_DRIVER} from '../src/design/sheetMotion.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

function harness(){
 let top=true,allowed=true,closed=0,current=null;
 const animations=[],positions=[];
 const motion=createSheetMotion({
  stop(){const old=current;current=null;old?.(false);},
  move:y=>positions.push(y),
  animate(kind,complete){animations.push({kind,complete});current=complete;},
 },{isTop:()=>top,dismissible:()=>allowed,close:()=>closed++});
 return {motion,animations,positions,setTop:x=>{top=x},lock:()=>{allowed=false},
  complete(finished=true){const old=current;current=null;old?.(finished);},
  closed:()=>closed,kinds:()=>animations.map(a=>a.kind)};
}
function ready(){const h=harness();h.motion.activate();h.complete();return h;}

test('Un seul driver sur la valeur animée et trois entrées de fermeture communes',()=>{
 const src=read('src/design/AlertPanel.tsx');
 assert.equal(SHEET_NATIVE_DRIVER,true);
 const calls=[...src.matchAll(/useNativeDriver:\s*([\w]+)/g)].map(m=>m[1]);
 assert.deepEqual(calls,['SHEET_NATIVE_DRIVER','SHEET_NATIVE_DRIVER']);
 assert.match(src,/const motion=motionRef.current,finish=useCallback\(\(\)=>\{if\(latest.current.isTop\(\)&&latest.current.dismissible\)Keyboard.dismiss\(\);motion.dismiss\(\)/);
 assert.match(src,/dismiss.current=finish/);
 assert.match(src,/onRequestClose=\{\(\)=>\{if\(viewport.visible\)Keyboard.dismiss\(\);else dismiss.current\?\.\(\);\}\}/);
 assert.equal((src.match(/onPress=\{finish\}/g)||[]).length,1);
 assert.match(src,/onPanResponderRelease:\(_,g\)=>motion.release\(g.dy,g.vy\)/);
 assert.match(src,/onPanResponderTerminate:motion.cancel/);
});
test('Fermeture répétée pendant ouverture ou animation : une seule fermeture',()=>{
 const h=harness();h.motion.activate();
 h.motion.dismiss();h.motion.dismiss();assert.deepEqual(h.kinds(),['open','close']);
 assert.equal(h.closed(),0);h.complete();assert.equal(h.closed(),1);
 h.motion.dismiss();h.animations.at(-1).complete(true);assert.equal(h.closed(),1);
});
test('Glissement court ou annulé revient à zéro, déplacement négatif borné et glissement long ferme',()=>{
 const h=ready();assert.equal(h.motion.canDrag(),true);h.motion.begin();
 h.motion.move(-10);h.motion.move(32);h.motion.release(32,0);assert.deepEqual(h.positions,[0,32]);
 assert.equal(h.kinds().at(-1),'settle');assert.equal(h.closed(),0);h.complete();
 h.motion.begin();h.motion.move(50);h.motion.cancel();assert.equal(h.kinds().at(-1),'settle');h.complete();
 h.motion.begin();h.motion.move(100);h.motion.release(100,0);assert.equal(h.kinds().at(-1),'close');h.complete();assert.equal(h.closed(),1);
});
test('Un panneau non fermable refuse retour, extérieur et glissement',()=>{
 const h=ready();h.lock();h.motion.dismiss();h.motion.begin();h.motion.move(120);h.motion.release(120,1);
 assert.equal(h.motion.canDrag(),false);assert.deepEqual(h.kinds(),['open']);assert.equal(h.closed(),0);
});
test('Enregistrement commencé pendant fermeture bloque le retrait du panneau',()=>{
 const h=ready();h.motion.dismiss();h.lock();h.complete();
 assert.equal(h.closed(),0);assert.equal(h.kinds().at(-1),'settle');h.complete();
 assert.equal(h.motion.canDrag(),false);
});
test('Panneau recouvert ou démonté : callback ancien ignoré même après retour',()=>{
 const h=ready();h.motion.dismiss();const old=h.animations.at(-1).complete;
 h.setTop(false);h.motion.deactivate();old(true);assert.equal(h.closed(),0);
 h.setTop(true);h.motion.activate();h.complete();old(true);assert.equal(h.closed(),0);
 h.motion.dismiss();h.complete();assert.equal(h.closed(),1);
});
test('Couche recouverte avant le cleanup ne ferme ni elle-même ni sa remplaçante',()=>{
 const h=ready();h.motion.dismiss();h.setTop(false);h.complete();assert.equal(h.closed(),0);
 h.motion.dismiss();assert.equal(h.closed(),0);
 h.motion.deactivate();h.setTop(true);h.motion.activate();h.complete();assert.equal(h.motion.canDrag(),true);
});
test('Animation interrompue sans nouvelle fermeture revient à la position ouverte',()=>{
 const h=ready();h.motion.dismiss();h.complete(false);assert.equal(h.kinds().at(-1),'settle');
 h.complete(false);assert.deepEqual(h.positions,[0]);assert.equal(h.closed(),0);assert.equal(h.motion.canDrag(),true);
});
test('Un message remplacé par un autre, même titre, possède une identité distincte',()=>{
 const src=read('src/design/AlertPanel.tsx');
 assert.match(src,/const id=\+\+nextMessageId/);
 assert.match(src,/setDialog\(\{\.\.\.m,id\}\)/);
 assert.match(src,/key=\{dialog.id\}/);
 assert.equal((src.match(/current.current!==dialog.id/g)||[]).length,2);
});
