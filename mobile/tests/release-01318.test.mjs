import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {ATMOSPHERE_FRAME,SKY_RATIO,skyFrame,atmosphereRange,atmosphereWeights} from '../src/design/atmosphereGeometry.ts';
import {PAGINATION_DOT,PAGINATION_STEP,paginationWidth,paginationRange,paginationPosition,carouselIndex,carouselHeight} from '../src/design/carouselGeometry.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

function jpegDimensions(bytes){
 for(let pos=2;pos+9<bytes.length;){
  const marker=bytes[pos+1],length=bytes.readUInt16BE(pos+2);
  if(marker===0xc0||marker===0xc2)return [bytes.readUInt16BE(pos+7),bytes.readUInt16BE(pos+5)];
  pos+=2+length;
 }
 throw Error('Dimensions JPEG absentes');
}
test('décor mesuré sur la carte extérieure : aucun retrait même avec 14 dp de padding, pixels proportionnels',()=>{
 const padding=14;
 assert.deepEqual(ATMOSPHERE_FRAME,{position:'absolute',top:0,right:0,bottom:0,left:0});
 for(const screen of [320,360,393,411,480,600,800]){
  const card=screen-32,page=card-2*padding,frame=skyFrame(card);
  assert.equal(frame.top,0);assert.equal(frame.left,0);assert.equal(frame.width,card);assert.equal(frame.left+frame.width,card);
  assert.ok(frame.width>page);assert.ok(Math.abs(frame.width/frame.height-SKY_RATIO)<1e-10);
  // A circle in the original image stays a circle; no independent height cap.
  assert.ok(Math.abs(frame.width/480-frame.height/380)<1e-10);
 }
});
test('les douze fichiers météo restent entiers à toute largeur : pixels source et échelle uniforme',()=>{
 const dir=new URL('../assets/weather/',import.meta.url),names=readdirSync(dir);
 assert.equal(names.length,12);
 for(const name of names){
  const [w,h]=jpegDimensions(readFileSync(new URL(name,dir)));
  assert.deepEqual([w,h],[480,380],name);
  for(const width of [288,328,361,379,568]){
   const f=skyFrame(width),sx=f.width/w,sy=f.height/h;
   assert.ok(Math.abs(sx-sy)<1e-10,name);
   assert.equal(f.left,0);assert.equal(f.top,0);
   assert.ok(Math.abs(f.width-w*sx)<1e-10);
   assert.ok(Math.abs(f.height-h*sy)<1e-10);
  }
 }
});
test('fondu exact, sans trou ni saut entre comptes, aller-retour et glissement interrompu',()=>{
 for(const page of [260,318,351,500]){
  assert.deepEqual(atmosphereRange(1,page),{inputRange:[0,page],outputRange:[0,1]});
  assert.deepEqual(atmosphereRange(2,page),{inputRange:[page,page*2],outputRange:[0,1]});
  const w=x=>atmosphereWeights(3,x*page,page,0,false,false).map(v=>Math.round(v*1000)/1000);
  assert.deepEqual(w(0),[1,0,0]);assert.deepEqual(w(.25),[.75,.25,0]);assert.deepEqual(w(.5),[.5,.5,0]);
  assert.deepEqual(w(1),[0,1,0]);assert.deepEqual(w(1.75),[0,.25,.75]);assert.deepEqual(w(2),[0,0,1]);
  assert.deepEqual(w(1.2),[0,.8,.2]);assert.deepEqual(w(.6),[.4,.6,0]);assert.deepEqual(w(0),[1,0,0]);
  assert.deepEqual(w(-1),[1,0,0]);assert.deepEqual(w(3),[0,0,1]);
  for(let i=0;i<=200;i++){const a=w(i/100);assert.ok(a.every(x=>x>=0&&x<=1));assert.ok(Math.abs(a.reduce((n,x)=>n+x,0)-1)<1e-8);}
 }
});
test('confidentialité, mouvements réduits et compte principal sans mesure initiale',()=>{
 assert.deepEqual(atmosphereWeights(3,180,360,2,false,true),[]);
 assert.deepEqual(atmosphereWeights(3,180,360,2,true,false),[0,0,1]);
 assert.deepEqual(atmosphereWeights(3,0,0,2,false,false),[0,0,1]);
 assert.deepEqual(atmosphereWeights(1,500,360,0,false,false),[1]);
 assert.deepEqual(atmosphereWeights(0,0,0,0,false,false),[]);
 assert.equal(carouselIndex(['a','b'],'b'),1);
});
test('pagination centrée, rail immobile et point actif continu : aucun saut au milieu ou retour',()=>{
 assert.equal(paginationWidth(1),0);assert.equal(paginationRange(360,1),null);
 for(const width of [260,318,351,500]){
  const rail=paginationWidth(3),left=(width-rail)/2;
  assert.equal(rail,2*PAGINATION_STEP+PAGINATION_DOT);
  assert.ok(Math.abs(left-(width-left-rail))<1e-10);
  for(const progress of [0,.5,1,1.5,2,1.1,.4,0]){
   const p=paginationPosition(progress*width,width,3);
   assert.ok(Math.abs(p-progress*PAGINATION_STEP)<1e-10);
   assert.ok(p>=0&&p+PAGINATION_DOT<=rail+1e-10);
  }
  assert.equal(paginationPosition(-100,width,3),0);
  assert.equal(paginationPosition(width*10,width,3),2*PAGINATION_STEP);
 }
 assert.equal(carouselHeight(['long','empty'],{long:1000,empty:180},'empty',true),1000);
 assert.equal(carouselHeight(['long','empty'],{long:1000,empty:180},'empty',false),180);
});
test('raccordement réel RN : dimensions extérieures et un seul offset natif pour fond fixe et pagination',()=>{
 const j=read('JalonDeux.tsx'),c=read('src/design/AccountCarousel.tsx'),b=read('src/design/BudgetIndicators.tsx');
 const card=j.slice(j.indexOf('function BudgetDonut(props'),j.indexOf('function DailyBudgetCard'));
 assert.match(card,/<View style=\{s.budgetCard\} onLayout=\{e=>setCardWidth\(e.nativeEvent.layout.width\)\}/);
 assert.ok(card.indexOf('<BudgetAtmosphere')<card.indexOf('<Text accessibilityRole="header"'));
 assert.ok(card.indexOf('<BudgetAtmosphere')<card.indexOf('<AccountCarousel'));
 assert.match(card,/cardWidth=\{cardWidth\}/);
 assert.match(card,/offset=\{offset\}/);assert.match(card,/motionOffset=\{offset\}/);
 assert.match(b,/ATMOSPHERE_FRAME,\{borderRadius:20,overflow:'hidden'\}/);
 assert.match(b,/skyFrame\(cardWidth\)/);assert.doesNotMatch(b,/maxWidth|maxHeight|resizeMode="stretch"/);
 assert.match(b,/offset.interpolate\(\{\.\.\.range,extrapolate:'clamp'\}\)/);
 assert.match(b,/backgroundColor:light\?'#eef0f4':'#191928'/);
 assert.match(b,/if\(hideAmounts\|\|!levels.some\(Boolean\)\)return null/);
 assert.match(b,/reduceMotion\|\|pageWidth<=0/);
 assert.match(c,/onScroll=\{Animated.event\(\[\{nativeEvent:\{contentOffset:\{x:scrollX\}\}\}\],\{useNativeDriver:true,listener:record\}\)\}/);
 assert.doesNotMatch(c,/renderBackground/);
 assert.ok(c.indexOf('</Animated.ScrollView></Animated.View>')<c.indexOf('width:paginationWidth(scopes.length)'));
 assert.match(c,/transform:\[\{translateX:dotPosition\}\]/);
 assert.match(c,/scopes.length>1&&<View pointerEvents="none"/);
 const record=c.slice(c.indexOf('const record='),c.indexOf('if(!scopes.length)return null'));
 assert.doesNotMatch(record,/set[A-Z]|setState/);
 assert.equal((j.match(/<AccountCarousel/g)||[]).length,2);
});
