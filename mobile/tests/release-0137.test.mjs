import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ringSegments,ringHit} from '../src/design/chartRing.ts';
import {mergeBrands,logoURL,institutionLogo} from '../src/design/bankBrands.ts';
import {carouselIndex,pageIndex} from '../src/design/carouselGeometry.ts';
import {stableUi} from '../src/design/uiProfile.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('logos uniquement depuis institution exacte et URL fournisseur autorisée',()=>{
 const logo='https://enablebanking.com/brands/FR/revolut/';
 const mapped=mergeBrands({},[{institution:'Revolut',logo},{institution:'LCL'}],[{name:'LCL',logo:'https://enablebanking.com/brands/FR/lcl/'}]);
 assert.equal(institutionLogo(mapped,'Revolut'),logo);
 assert.equal(institutionLogo(mapped,'LCL'),'https://enablebanking.com/brands/FR/lcl/');
 assert.equal(institutionLogo(mapped,'revolut'),null);
 assert.equal(institutionLogo(mapped,'Compte Revolut'),null);
 assert.equal(institutionLogo(mapped,undefined),null);
 assert.equal(institutionLogo(mapped,'constructor'),null);
 assert.equal(institutionLogo(mergeBrands(mapped,[]),'Revolut'),logo);
 for(const url of ['http://enablebanking.com/brands/FR/revolut/','https://other.example/brands/FR/revolut/','https://enablebanking.com/brands/FR/revolut/?id=123','https://enablebanking.com/brands/FR/%2f/','https://user@enablebanking.com/brands/FR/revolut/','https://enablebanking.com/other/'])assert.equal(logoURL(url),null);
 assert.equal(institutionLogo(mergeBrands({},[{institution:'Unknown',logo:'https://wrong.example/'}]),'Unknown'),null);
});

test('anneau proportionnel : petite part étendue dans la couronne invisible, trait voisin exact',()=>{
 const arcs=ringSegments([{id:'tiny',amount:1,color:'yellow'},{id:'rest',amount:999,color:'blue'}],1000,87,9,5);
 const touch=(f,r=87)=>ringHit(arcs,150+r*1.5*Math.sin(f*2*Math.PI),150-r*1.5*Math.cos(f*2*Math.PI),300);
 assert.equal(touch(.0005),'tiny');assert.equal(touch(.018,87),'rest');assert.equal(touch(.018,67),'tiny');
 assert.equal(touch(.982,67),'tiny');assert.equal(touch(.2,67),'rest');assert.equal(touch(.018,52),'centre');
 assert.equal(arcs.reduce((n,r)=>n+r.amount,0),1000);
 assert.ok(arcs.every(a=>a.length+a.width<=a.span+1e-8));
 assert.equal(ringHit(arcs,0,0,300),null);
 const two=ringSegments([{id:'a',amount:2,color:'x'},{id:'b',amount:2,color:'y'},{id:'r',amount:996,color:'z'}],1000,87,9,5);
 assert.equal(ringHit(two,150+67*1.5*Math.sin(.003*2*Math.PI),150-67*1.5*Math.cos(.003*2*Math.PI),300),'b');
});

test('pagination : compte principal, arrondi, bornage et restauration de préférence',()=>{
 assert.equal(carouselIndex(['a','b'],'b'),1);assert.equal(carouselIndex(['a','b'],'absent'),0);assert.equal(carouselIndex([],null),0);
 assert.equal(pageIndex(-50,300,3),0);assert.equal(pageIndex(149,300,3),0);assert.equal(pageIndex(151,300,3),1);assert.equal(pageIndex(10000,300,3),2);assert.equal(pageIndex(100,0,2),0);
 assert.equal('nav' in stableUi({hideNavLabels:true}),false);assert.equal(stableUi({hideNavLabels:true}).hideNavLabels,true);
});

test('entrée Android : détail unique comptes, création manuelle retirée, actions et données préservées',()=>{
 const src=read('JalonDeux.tsx'),bank=read('LiveBankPanel.tsx'),details=src.slice(src.indexOf('function AccountDetails'),src.indexOf('function Screen'));
 assert.doesNotMatch(src,/createTestAccount|createBook|Ajouter un compte manuel/);
 assert.match(src,/section==='accounts'&&data&&<Card title="Mes comptes"/);
 assert.match(src,/setAccountSheetId\(x.account.id\)/);assert.match(src,/<AccountDetails key=\{accountSheetId\}/);assert.match(details,/<BottomSheet/);assert.match(details,/<AccountDisplay/);assert.match(details,/deleteAccountCascade\(active.account.id,'SUPPRIMER'\)/);assert.match(details,/typed detail=/);
 assert.match(src,/Comptes masqués ou doublons exclus/);assert.match(src,/<BankLogo institution=\{x.account.id.startsWith\('eb:'\)\?x.account.institution/);assert.match(bank,/mergeBrands\(brandsRef.current,connections,banks\)/);assert.match(bank,/onBrands\?\.\(next\)/);assert.match(bank,/<Card title="Connexions bancaires"/);
 assert.match(src,/const tabs=\[\{id:'home',label:'Budget',icon:'navBudget'\},\{id:'pockets',label:'Pochettes',icon:'navPockets'\},\{id:'forecast',label:'Analyse',icon:'navAnalysis'\}\]/);assert.match(src,/\['Outils',\[\['estimate','Estimer','abacus'\]/);
 const menu=src.slice(src.indexOf("{section==='menu'&&"),src.indexOf("{section==='settings'&&"));
 assert.doesNotMatch(menu,/\['pockets'/);assert.match(menu,/\['accounts','Comptes','bank'\]/);
});

test('entrée Android : carte partagée, carrousel natif, deux donuts et détail en panneau',()=>{
 const src=read('JalonDeux.tsx'),car=read('src/design/AccountCarousel.tsx'),theme=read('src/design/nativeTheme.tsx');
 assert.match(read('src/design/components.tsx'),/cardSurface,cardShadows/);assert.match(src,/<Card onLayout/);assert.match(theme,/'#191928':'#eef0f4'/);
 assert.equal((src.match(/<AccountCarousel/g)||[]).length,1);
 assert.match(src,/<AccountCard title="Relevé"/);assert.match(src,/initialId=\{props.selected\?\?props.prefs.mainAccountId\}/);
 assert.match(car,/horizontal pagingEnabled nestedScrollEnabled disableIntervalMomentum snapToInterval=\{width\}/);assert.match(car,/animated:!!animated&&!reduceMotion/);assert.match(car,/scrollEnabled=\{scopes.length>1\}/);assert.doesNotMatch(src,/<SwipeRow/);
 const page=src.slice(src.indexOf('function BudgetDonutPage'),src.indexOf('function BudgetDonut(props'));
 assert.match(page,/if\(!level&&entry.children.length\)/);assert.match(page,/<BottomSheet title=\{selectedDetail.label\}/);assert.match(page,/selectedDetail.children.map/);assert.doesNotMatch(page,/setPath|for\(const id of path\)/);assert.match(page,/setRule\(null\)/);
 assert.match(read('src/design/AlertPanel.tsx'),/<KeyboardScroll viewportManaged[^>]+keyboardShouldPersistTaps/);
 const app=JSON.parse(read('app.json'));assert.equal(app.expo.android.package,'fr.manu.alfred.banque');
});
