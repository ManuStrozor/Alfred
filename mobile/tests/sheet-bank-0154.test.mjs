import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {sheetViewport,revealScrollOffset,createRevealEpoch} from '../src/design/keyboardInset.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Keyboard keeps the complete sheet above IME, not only scroll padding; no double compensation',()=>{
 const full={screenY:0,height:800,overlap:300,visible:true};
 let s=sheetViewport(800,0,full,null,24);
 assert.equal(s.overlap,300);assert.equal(s.available,500);assert.equal(s.maxHeight,470);
 // adjustResize already shortened root, including transient order before next native event.
 s=sheetViewport(500,0,full,null,24);assert.equal(s.overlap,0);assert.equal(s.maxHeight,470);
 s=sheetViewport(500,0,{screenY:0,height:500,overlap:0,visible:true},500,24);assert.equal(s.overlap,0);
 // Nonzero origin/status bar; absolute keyboard coordinate fallback.
 s=sheetViewport(800,24,null,500,24);assert.equal(s.overlap,324);
 s=sheetViewport(476,24,null,500,24);assert.equal(s.overlap,0);
});
test('Changes in keyboard height and hide recover natural sheet placement, short screen, header and body focus',()=>{
 let s=sheetViewport(800,0,{screenY:0,height:800,overlap:640,visible:true},null,24);
 assert.equal(s.available,160);assert.equal(s.maxHeight,130);
 s=sheetViewport(800,0,{screenY:0,height:800,overlap:260,visible:true},null,24);assert.equal(s.available,540);
 s=sheetViewport(800,0,{screenY:0,height:800,overlap:0,visible:false},null,24);assert.equal(s.overlap,0);assert.equal(s.maxHeight,704);
 // A lost/stale RN keyboardDidHide must not leave the window lifted.
 s=sheetViewport(800,0,{screenY:0,height:800,overlap:0,visible:false,authoritative:true},500,24);assert.equal(s.overlap,0);assert.equal(s.visible,false);
 assert.equal(revealScrollOffset(100,120,200,290,50),132);
 assert.equal(revealScrollOffset(100,120,200,150,30),100);
 assert.equal(revealScrollOffset(100,120,200,90,30),58);
 // Main screen only: remaining overlap, not full keyboard height.
 assert.equal(revealScrollOffset(100,120,200,290,50,80),212);
 const e=createRevealEpoch(),old=e.next();e.cancel();assert.equal(e.current(old),false);const next=e.next();assert.equal(e.current(next),true);
});
test('Native IME math: edge-to-edge, adjustResize and legacy visible-frame fallback, keyboard hidden',t=>{
 if(spawnSync('java',['-version'],{encoding:'utf8'}).status!==0){t.skip('JVM absent; Android build checks compiled source');return;}
 const dir=mkdtempSync(join(tmpdir(),'alfred-ime-'));
 try{
 const source=read('native/pull/ImeViewportMath.java').replace(/^package .*;\n/m,'');
 const harness=`public class ImeContract {
 static void check(int y,int bottom,int window,int frame,int ime,int nav,boolean visible,boolean independent,int expected,boolean expectedVisible){
  var result=ImeViewportMath.measure(y,bottom,window,frame,ime,nav,visible,independent,80);
  if(result.overlap!=expected||result.visible!=expectedVisible)throw new AssertionError("got "+result.overlap+" "+result.visible);
 }
 public static void main(String[] args){
  check(0,800,800,800,300,24,true,true,300,true);
  check(0,500,800,500,300,24,true,true,0,true);
  check(0,500,500,500,300,24,true,false,0,true);
  check(0,800,800,500,0,24,false,false,300,true);
  check(24,800,800,776,0,24,false,true,0,false);
  check(0,800,800,300,500,24,true,true,500,true);
  System.out.println("IME native assertions passed");
 }
}`;
 const file=join(dir,'ImeContract.java');writeFileSync(file,harness+'\n'+source);
 const r=spawnSync('java',[file],{encoding:'utf8',timeout:30000});
 assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/IME native assertions passed/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('Actual sheet entry point observes Dialog root, moves entire surface and rejects stale reveals on nested layers',()=>{
 const sheet=read('src/design/AlertPanel.tsx'),scroll=read('src/design/KeyboardScroll.tsx'),native=read('native/pull/AlfredImeViewportManager.java'),plugin=read('plugins/withAlfredPull.js');
 assert.match(sheet,/<Modal[\s\S]*<ImeViewportSurface/);
 assert.match(sheet,/bottom:viewport\.overlap,maxHeight:viewport\.maxHeight/);
 assert.match(sheet,/editableTitle[\s\S]*<KeyboardScroll viewportManaged/);
 assert.match(sheet,/previousTop\.current!==topId[\s\S]*Keyboard\.dismiss/);
 assert.match(sheet,/active=\{active\}/);
 assert.match(scroll,/!active\|\|viewportManaged&&!viewportVisible/);
 assert.match(scroll,/revealEpoch\.current\(epoch\)/);
 assert.match(scroll,/!viewportManaged&&overlap>0/);
 assert.match(native,/getRootWindowInsets\(this\)/);
 assert.match(native,/removeOnGlobalLayoutListener/);
 assert.match(plugin,/AlfredImeViewportManager\.java/);
 assert.match(plugin,/ImeViewportMath\.java/);
});
test('Bank sheet forget direct, guarded and confirmed; explicit balanced controls and no duplicate sync message',()=>{
 const bank=read('LiveBankPanel.tsx');
 assert.doesNotMatch(bank,/Réglages techniques|setAdvanced|syncMsg|setSyncMsg/);
 assert.match(bank,/label="Ajouter" accessibilityLabel="Ajouter une banque"/);
 assert.match(bank,/label="Synchroniser" accessibilityLabel="Synchroniser toutes les banques"/);
 assert.match(bank,/flexDirection:compact\?'column':'row'/);
 assert.match(bank,/flex:1,minWidth:0/);
 assert.match(bank,/button\('Oublier l’appairage',\(\)=>showAlfredMessage\('Oublier l’appairage \?'/);
 assert.match(bank,/Les autorisations bancaires ne sont pas révoquées et les comptes, opérations et budgets déjà enregistrés restent/);
 assert.match(bank,/style:'destructive',onPress:\(\)=>run\(async\(\)=>\{await brandWrites\.current;await forget\(\)/);
 assert.match(bank,/note\(result\.message,!onStart,bankRefreshTitle\(result\.status\)\)/);
 assert.match(bank,/if\(result\.error\)onSyncError/);
});
