import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';
import {createSheetMotion} from '../src/design/sheetMotion.ts';

const root=fileURLToPath(new URL('../',import.meta.url));
const read=p=>readFileSync(join(root,p),'utf8');
/** Every screen uses the shared native modal. Non-default dismissibility is
 * only a transient, auditable protection; never a static false or an arbitrary
 * predicate. New lock owners must consciously extend the documented contract. */
const allowedLocks=new Map([
 ['JalonDeux.tsx',new Set(['!disabled','!saving','!locked'])],
 ['LiveBankPanel.tsx',new Set(['!disabled'])],
 ['src/design/AlertPanel.tsx',new Set(['!progress'])],
 ['src/design/AutomaticBankSyncPanel.tsx',new Set(['!locked'])],
 ['src/design/ChatGptConnector.tsx',new Set(['!locked'])],
 ['src/design/CommitmentEditor.tsx',new Set(['!saving'])],
 ['src/design/DisplaySettingsPanel.tsx',new Set(['!locked'])],
 ['src/design/PocketOrderPanel.tsx',new Set(['!active'])],
 ['src/design/ReminderSettingsPanel.tsx',new Set(['!locked'])],
 ['src/design/Selectors.tsx',new Set(['!disabled'])],
]);
function inspect(name,source){
 const file=ts.createSourceFile(name,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),errors=[],sheets=[];
 const report=(n,message)=>errors.push(`${name}:${file.getLineAndCharacterOfPosition(n.getStart(file)).line+1}: ${message}`);
 function visit(n){
  if(ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)){
   const tag=n.tagName.getText(file),attrs=n.attributes.properties;
   if(tag==='Modal'&&name!=='src/design/AlertPanel.tsx')report(n,'use the shared BottomSheet');
   if(tag==='BottomSheet'||tag==='FormPanel'){
    const prop=new Map(attrs.filter(ts.isJsxAttribute).map(a=>[a.name.getText(file),a.initializer]));
    sheets.push({tag,name});
    if(attrs.some(ts.isJsxSpreadAttribute))report(n,'spread attributes can override the standard dismissal contract');
    if(!prop.get('close'))report(n,'close callback required');
    if(prop.has('dismissible')){
     const expression=prop.get('dismissible');
     const lock=expression&&ts.isJsxExpression(expression)&&expression.expression?.getText(file);
     if(!allowedLocks.get(name)?.has(lock))report(n,`non-standard dismissal guard: ${lock??'missing predicate'}`);
    }
    if(prop.has('ownScroll')||prop.has('beforeDismiss')||prop.has('fixedContent')){
     const reorder=name==='src/design/PocketOrderPanel.tsx'&&prop.has('ownScroll')&&prop.has('beforeDismiss')&&prop.has('fixedContent');
     // Large lattice uses the exact same shared handle-only scrolling mode,
     // without a save gate or a separate native modal. All closures remain standard.
     const catalogue=name==='LiveBankPanel.tsx'&&prop.get('title')?.getText(file)==='"Ajouter une banque"'&&prop.has('ownScroll')&&!prop.has('beforeDismiss')&&!prop.has('fixedContent');
     if(!reorder&&!catalogue)report(n,'custom scrolling/save-on-close requires the reviewed common-sheet contract');
    }
   }
  }
  ts.forEachChild(n,visit);
 }
 visit(file);return {errors,sheets};
}
function sources(dir){
 return readdirSync(dir,{withFileTypes:true}).flatMap(e=>{
  if(e.name.startsWith('.')||['node_modules','tests','android','ios','native','build','dist'].includes(e.name))return [];
  const p=join(dir,e.name);return e.isDirectory()?sources(p):e.isFile()&&e.name.endsWith('.tsx')?[p]:[];
 });
}
test('all bottom sheets use the common dismissal contract, with reviewed transient locks only',()=>{
 const report=sources(root).flatMap(path=>{const name=relative(root,path);return [inspect(name,readFileSync(path,'utf8'))];});
 assert.ok(report.flatMap(x=>x.sheets).length>=50,'audit must reach the actual app entry and design components');
 assert.deepEqual(report.flatMap(x=>x.errors),[]);
 // Guards in these components are actual operations/gestures, not constant true
 // flags disguised by a wait label, or conditions based on form completeness.
 assert.match(read('JalonDeux.tsx'),/function FormPanel[\s\S]*?return <BottomSheet title=\{title\} close=\{close\} editableTitle=\{editableTitle\} dismissible=\{!saving\}/);
 assert.match(read('JalonDeux.tsx'),/const locked=saving\|\|applying/);
 assert.match(read('LiveBankPanel.tsx'),/const disabled=busy\|\|locked/);assert.match(read('LiveBankPanel.tsx'),/<BottomSheet title="Ajouter une banque"[^\n]*ownScroll><BankCatalogGrid/);
 assert.match(read('src/design/ChatGptConnector.tsx'),/locked=saving\|\|directBusy\|\|association==='lecture'/);
 for(const name of ['DisplaySettingsPanel','ReminderSettingsPanel'])assert.match(read(`src/design/${name}.tsx`),/locked=saving\|\|applying/);
 const automatic=read('src/design/AutomaticBankSyncPanel.tsx');
 assert.match(automatic,/const locked=saving\|\|busy,controlsLocked=locked\|\|pending/);
 assert.match(automatic,/<BottomSheet title="Synchronisation automatique" close=\{\(\)=>\{if\(!locked\)edit\(false\);\}\} dismissible=\{!locked\}/);
 assert.match(automatic,/finally\{applying.current=false;if\(mounted.current\)setBusy\(false\);\}/);
 assert.match(automatic,/<Button label="Appliquer" disabled=\{controlsLocked\}/);
 assert.match(read('src/design/AlertPanel.tsx'),/progress=kind==='progress'/);
 assert.match(read('src/design/PocketOrderPanel.tsx'),/setActive\(id\)/);assert.match(read('src/design/PocketOrderPanel.tsx'),/setActive\(null\)/);
 // Explicit regression: the old panel was disabled permanently. This contract
 // fails on that original JSX even with normal title/close wiring.
 const original='function PocketOrderPanel(){return <BottomSheet title="Réorganiser" close={close} dismissible={false}>…</BottomSheet>}';
 assert.match(inspect('src/design/PocketOrderPanel.tsx',original).errors.join('\n'),/non-standard dismissal guard: false/);
});

test('outside, return, and native sheet handle call the same common dismissal gate; custom scroll cannot steal the top handle',()=>{
 const src=read('src/design/AlertPanel.tsx'),native=read('native/pull/AlfredSheetManager.java'),surface=read('src/design/SheetSurface.tsx');
 assert.match(src,/dismiss.current=finish/);assert.match(src,/onRequestClose=\{\(\)=>\{if\(viewport.visible\)Keyboard.dismiss\(\);else dismiss.current\?\.\(\);\}\}/);
 assert.match(src,/accessibilityLabel="Fermer le panneau" disabled=\{!dismissible\|\|preparing\} onPress=\{finish\}/);
 assert.match(src,/onAlfredSheet=\{e=>\{if\(e.nativeEvent.epoch===nativeEpoch.current&&latest.current.isTop\(\)\)finish\(\);\}\}/);
 assert.match(src,/beforeDismiss:\(\)=>\{\s*const result=latest.current.beforeDismiss\?\.\(\)\?\?true/);
 assert.match(src,/sheetHandleHeight=\{ownScroll\?\(short\?24:44\):0\}/);assert.match(src,/\{fixedContent\}\s*\{ownScroll\?<View[\s\S]*?\{children\}<\/View>:<KeyboardScroll/);
 assert.match(src,/sheetPreparing=\{preparing\}/);assert.match(native,/token==waitGeneration&&waiting&&!preparing/);
 assert.match(surface,/sheetHandleHeight=\{sheetHandleHeight\}/);
 assert.match(native,/gesture.down\(enabled&&!waiting&&!preparing&&eligibleStart\(startX,startY,density\)\)/);
 assert.match(native,/if\(handleHeightDp>0\)[^\n]*SheetGesture.insideHandle/);
 assert.match(native,/return eligibleAt\(this,x,y\)/);
});

function harness(beforeDismiss){
 let complete=null,top=true,allowed=true,closed=0;const kinds=[],positions=[];
 const motion=createSheetMotion({stop(){const old=complete;complete=null;old?.(false)},move:y=>positions.push(y),animate(kind,cb){kinds.push(kind);complete=cb;}},{isTop:()=>top,dismissible:()=>allowed,close:()=>closed++,beforeDismiss});
 const finish=()=>{const old=complete;complete=null;old?.(true);};motion.activate();finish();
 return {motion,finish,kinds,positions,closed:()=>closed,top:v=>top=v,allowed:v=>allowed=v};
}
const tick=()=>new Promise(r=>setImmediate(r));
test('each common dismissal serializes save-on-close; failure keeps the same sheet usable, next intent retries',async()=>{
 for(const source of ['handle','outer','back']){
  let calls=0,settle;const h=harness(()=>{calls++;return new Promise(r=>{settle=r})});
  const dismiss=()=>{if(source==='handle'){h.motion.begin();h.motion.move(80);h.motion.release(80,0);}else h.motion.dismiss();};
  dismiss();assert.equal(calls,1);assert.equal(h.motion.canDrag(),false);h.motion.dismiss();dismiss();assert.equal(calls,1);assert.equal(h.closed(),0);
  settle(false);await tick();assert.equal(h.kinds.at(-1),'settle');h.finish();assert.equal(h.motion.canDrag(),true);assert.equal(h.closed(),0);
  dismiss();assert.equal(calls,2);settle(true);await tick();assert.equal(h.kinds.at(-1),'close');h.finish();assert.equal(h.closed(),1);h.motion.dismiss();assert.equal(calls,2);
 }
});
test('rejected or stale async gate cannot close its own hidden layer or a covering sheet',async()=>{
 let resolve;const h=harness(()=>new Promise(r=>resolve=r));
 h.motion.dismiss();h.top(false);h.motion.deactivate();resolve(true);await tick();assert.equal(h.closed(),0);
 h.top(true);h.motion.activate();h.finish();assert.equal(h.motion.canDrag(),true);
 let attempts=0;const r=harness(()=>{attempts++;if(attempts===1)return Promise.reject(Error('write failed'));return true;});r.motion.dismiss();await tick();assert.equal(r.kinds.at(-1),'settle');r.finish();assert.equal(r.closed(),0);r.motion.dismiss();r.finish();assert.equal(r.closed(),1);
});
