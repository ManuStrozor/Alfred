import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {availableCatalogBanks,bankGridLayout,BANK_GRID_GAP} from '../src/design/bankCatalog.ts';

const catalog=Array.from({length:64},(_,i)=>({name:`Banque ${i+1}`,logo:`https://enablebanking.com/brands/FR/test-${i+1}/`}));
test('all matching institutions, preserving exact provider identity and excluding connected banks',()=>{
 const connections=[{institution:'Banque 1',status:'active'},{institution:'Banque 28',status:'expired'}];
 const results=availableCatalogBanks(catalog,connections,'');
 assert.equal(results.length,62);assert.equal(results.at(-1),catalog.at(-1));
 assert.deepEqual(results,catalog.filter(b=>!connections.some(c=>c.institution===b.name)));
 assert.deepEqual(availableCatalogBanks(catalog,connections,'  BANQUE 2  '),catalog.filter(b=>b.name.startsWith('Banque 2')&&b.name!=='Banque 28'));
 assert.deepEqual(availableCatalogBanks(catalog,connections,'inconnue'),[]);
 assert.equal(availableCatalogBanks(catalog,[],'Banque').length,64);
 assert.equal(availableCatalogBanks(catalog,[{institution:'banque 1'}],'Banque 1')[0],catalog[0],'catalog identity is exact, search only is case-insensitive');
});
test('four-column geometry on standard phones and accessible adaptive targets',()=>{
 for(const width of [318,342,358,388,700])assert.equal(bankGridLayout(width,1).columns,4);
 assert.ok(bankGridLayout(278,1).columns<4);
 assert.ok(bankGridLayout(358,2).columns<4);
 for(const width of [220,278,318,342,358,388,700])for(const scale of [1,1.3,1.6,2]){
  const {columns,tileWidth,logoSize,tileHeight}=bankGridLayout(width,scale);
  assert.ok(columns>=1&&columns<=4);assert.ok(tileWidth>=48);assert.ok(tileHeight>=48);
  assert.ok(columns*tileWidth+(columns-1)*BANK_GRID_GAP<=width);assert.ok(logoSize<=tileWidth-16);
 }
});
test('live Android picker uses the complete grid, standard sheet and exact bank action with accessible logo-only tiles',()=>{
 const panel=readFileSync(new URL('../LiveBankPanel.tsx',import.meta.url),'utf8');
 const sheet=panel.slice(panel.indexOf('<BottomSheet title="Ajouter une banque"'),panel.indexOf('{connections.map(b=>'));
 const grid=panel.slice(panel.indexOf('function BankCatalogGrid'),panel.indexOf('export type LocalAccess'));
 const logo=panel.slice(panel.indexOf('function Logo'),panel.indexOf('function BankCatalogGrid'));
 assert.match(grid,/SearchField label="Rechercher une banque" value=\{query\} set=\{setQuery\}/);
 assert.match(sheet,/close=\{\(\)=>\{setCatalog\(false\)\}\} dismissible=\{!disabled\} ownScroll/);
 assert.match(sheet,/BankCatalogGrid banks=\{banks\} connections=\{connections\} disabled=\{disabled\} onSelect=\{name=>run\(\(\)=>begin\(name\)\)\}/);
 assert.doesNotMatch(sheet+grid,/\.slice\(|<Text\s|<Text>/);
 assert.match(grid,/<FlatList<Bank>/);assert.match(grid,/numColumns=\{layout.columns\}/);assert.match(grid,/data=\{results\}/);assert.match(grid,/availableCatalogBanks\(banks,connections,query\)/);assert.doesNotMatch(grid,/banks\.map\(/);
 assert.match(grid,/accessibilityRole="button" accessibilityLabel=\{bank.name\} accessibilityState=\{\{disabled\}\}/);
 assert.match(grid,/onPress=\{\(\)=>onSelect\(bank.name\)\}/);
 assert.match(grid,/<Logo name=\{bank.name\} value=\{bank.logo\} size=\{layout.logoSize\} identify\/>/);
 assert.match(logo,/<BankBrandLogo value=\{value\} size=\{size\}/);assert.match(logo,/identify\?name:name.slice\(0,2\)/);const common=readFileSync(new URL('../src/design/BankLogo.tsx',import.meta.url),'utf8');assert.match(common,/bankLogoThumbnail\(value,imageSize,PixelRatio.get\(\)\)/);assert.match(common,/resizeMethod="resize" fadeDuration=\{0\}/);
 assert.match(panel,/<Card title="Connexions bancaires">/);
});
