import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {COMFORT_LEVELS} from '../src/domain/budgetIndicators.ts';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const skies=['storm','rain','cloudy','breaks','sun','bright-sun'];
const names=skies.flatMap(s=>['dark','light'].map(t=>s+'-'+t+'.jpg'));
const directory=new URL('../assets/weather/',import.meta.url);

function jpegDimensions(bytes){
 for(let pos=2;pos+9<bytes.length;){
  assert.equal(bytes[pos],0xff);
  const marker=bytes[pos+1],length=bytes.readUInt16BE(pos+2);
  if(marker===0xc0||marker===0xc2)return [bytes.readUInt16BE(pos+7),bytes.readUInt16BE(pos+5)];
  assert.ok(length>=2);pos+=2+length;
 }
 throw new Error('Dimensions JPEG absentes');
}
test('six illustrations locales distinctes déclinées pour les deux thèmes, dimensions et poids bornés',()=>{
 assert.deepEqual(readdirSync(directory).sort(),[...names].sort());
 let total=0;const hashes=new Set();
 for(const name of names){
  const b=readFileSync(new URL(name,directory));
  assert.equal(b.readUInt16BE(0),0xffd8);assert.equal(b.readUInt16BE(b.length-2),0xffd9);
  assert.deepEqual(jpegDimensions(b),[480,380]);
  assert.ok(b.length<60000);total+=b.length;hashes.add(createHash('sha256').update(b).digest('hex'));
 }
 assert.equal(hashes.size,12);assert.ok(total<300000);
});

test('fonds statiques par niveau de confort avec masque de confidentialité et calque non interactif',()=>{
 const source=read('src/design/BudgetIndicators.tsx');
 COMFORT_LEVELS.forEach((level,i)=>{
  const line=source.split('\n').find(l=>l.trim().startsWith("'"+level+"':"));
  assert.ok(line,level);
  for(const theme of ['dark','light'])assert.ok(line.includes(theme+":require('../../assets/weather/"+skies[i]+"-"+theme+".jpg')"));
 });
 assert.match(source,/if\(!comfort\|\|hideAmounts\)return null/);
 assert.match(source,/source=\{light\?a.light:a.dark\}/);
 assert.match(source,/pointerEvents="none" accessible=\{false\} importantForAccessibility="no-hide-descendants"/);
 assert.match(source,/fadeDuration=\{0\}/);assert.match(source,/height:'46%',maxHeight:340/);
 assert.doesNotMatch(source,/https?:\/\/|Animated|setInterval|requestAnimationFrame/);
 assert.match(read('JalonDeux.tsx'),/<View style=\{s.budgetCard\}>\s*<BudgetAtmosphere comfort=\{homeComfort\}\/>/);
});
