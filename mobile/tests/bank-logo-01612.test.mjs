import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as brands from '../src/design/bankBrands.ts';
const base='https://enablebanking.com/brands/FR/Revolut/';
const thumb=(n)=>base+'-/preview/'+n+'x'+n+'/';
test('provider thumbnail is bounded and proportional, density buckets are stable, only exact verified original URLs accepted',()=>{
 assert.equal(brands.bankLogoThumbnail(base,31,3),thumb(96));
 assert.equal(brands.bankLogoThumbnail(base,64,3),thumb(192));
 assert.equal(brands.bankLogoThumbnail(base,75,3),thumb(256));
 assert.equal(brands.bankLogoThumbnail(base,91,4),thumb(384));
 assert.equal(brands.bankLogoThumbnail(base,100000,1000),thumb(384));
 assert.equal(brands.bankLogoThumbnail(base,NaN,Infinity),thumb(96));
 const accented='https://enablebanking.com/brands/FR/Soci%C3%A9t%C3%A9%20G%C3%A9n%C3%A9rale/';
 assert.equal(brands.bankLogoThumbnail(accented,75,3),accented+'-/preview/256x256/');
 for(const invalid of [null,undefined,'http://enablebanking.com/brands/FR/Revolut/','https://other.example/brands/FR/Revolut/','https://enablebanking.com.evil.example/brands/FR/Revolut/','https://user@enablebanking.com/brands/FR/Revolut/','https://enablebanking.com:8888/brands/FR/Revolut/',base+'?id=abc',base+'#tag','https://enablebanking.com/brands/FR/a%2fb/',base+'-/preview/9999x9999/','https://enablebanking.com/brands/FIN/Nordea/','https://enablebanking.com/brands/fr/Nordea/'])assert.equal(brands.bankLogoThumbnail(invalid,90,3),null);
 assert.equal(brands.logoURL(base),base);assert.equal(brands.logoURL(thumb(192)),null,'only raw provider URLs may be stored in the brand cache');
 assert.equal(brands.normalizeBrands({a:base,b:thumb(192)}).a,base);assert.equal(brands.normalizeBrands({a:base,b:thumb(192)}).b,undefined);
});
// Exercise actual shared logo renderer, including error callback and re-render.
function harness(){
 const src=readFileSync(new URL('../src/design/BankLogo.tsx',import.meta.url),'utf8');
 const segment=src.slice(src.indexOf('export function BankBrandLogo')).replaceAll('export function','function');
 const compiled=ts.transpileModule(segment,{compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.CommonJS}}).outputText;
 let states=[],cursor=0,density=3;const React={createElement(type,props,...children){return {type,props:props??{},children};}};
 const hooks={useMemo:fn=>fn(),useRef(initial){const i=cursor++;if(!(i in states))states[i]={current:initial};return states[i];},useState(initial){const i=cursor++;if(!(i in states))states[i]=initial;return [states[i],v=>{states[i]=typeof v==='function'?v(states[i]):v;}];}};
 const scope={React,...hooks,...brands,PixelRatio:{get:()=>density},View:'View',Image:'Image',Icon:'Icon'};
 const funcs=new Function(...Object.keys(scope),compiled+';return {BankBrandLogo,BankLogo};')(...Object.values(scope));
 return {render(props){cursor=0;return funcs.BankBrandLogo(props);},account:funcs.BankLogo,setDensity:x=>density=x};
}
test('shared logo actually requests only the thumbnail, keeps contain, native resize, zero fade and falls back without requesting original',()=>{
 const h=harness(),props={value:base,size:80,borderRadius:9,fallbackBackground:'#363655',fallback:'Revolut',flexibleFallback:true};let tree=h.render(props),img=tree.children[0];
 assert.equal(img.type,'Image');assert.equal(img.props.source.uri,thumb(256));assert.notEqual(img.props.source.uri,base);assert.equal(img.props.resizeMode,'contain');assert.equal(img.props.resizeMethod,'resize');assert.equal(img.props.fadeDuration,0);assert.equal(img.props.style.width,75);assert.equal(tree.props.style.height,80);
 // Once a thumbnail fails, the fallback name stays selectable and no original URL is downloaded.
 img.props.onError();tree=h.render(props);assert.equal(tree.children[0],'Revolut');assert.equal(tree.props.style.height,undefined);assert.equal(tree.props.style.backgroundColor,'#363655');
 const second={...props,value:'https://enablebanking.com/brands/FR/LCL/'};tree=h.render(second);assert.equal(tree.children[0].props.source.uri,second.value+'-/preview/256x256/');
 // A stale event from an earlier tile cannot replace the current valid image.
 img.props.onError();tree=h.render(second);assert.equal(tree.children[0].type,'Image');
 tree=h.render({...props,value:'https://evil.example/x'});assert.equal(tree.children[0],'Revolut');
 const account=h.account({institution:'Revolut',brands:{Revolut:base}});assert.equal(account.props.value,base);assert.equal(account.props.size,36);assert.equal(account.props.borderRadius,11);
});

test('provider countries beyond France use the same validated bounded logo path, with no exception per bank',()=>{
 for(const country of ['BE','FI','DE','NL','GB','FR']){const raw=`https://enablebanking.com/brands/${country}/Marque%20Fictive/`;assert.equal(brands.logoURL(raw),raw);assert.equal(brands.bankLogoThumbnail(raw,75,3),raw+'-/preview/256x256/');assert.equal(brands.institutionLogo(brands.mergeBrands({},[{institution:'Banque fictive',logo:raw}]),'Banque fictive'),raw);}
 const iban='https://enablebanking.com/brands/BE/iBanFirst/';assert.equal(brands.bankLogoThumbnail(iban,75,3),iban+'-/preview/256x256/');
});
