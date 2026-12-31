/** Presentation preferences only. Legacy version-1 profiles carried extra
 * layout fields; read their five meaningful settings and ignore the rest. */
export type UiProfile={version:1;theme:'dark'|'light'|'system';hideAmounts:boolean;hideNavLabels:boolean;recent:number;reduceMotion:boolean;cardShadows?:boolean;hideNavOnScroll?:boolean};
type Legacy={lightTheme?:boolean;hideAmounts?:boolean;hideNavLabels?:boolean;transLimit?:number;uiProfile?:unknown};
export function validUiProfile(x:unknown):x is UiProfile{
 if(!x||typeof x!=='object'||Array.isArray(x))return false;
 const v=x as UiProfile;
 return v.version===1&&['dark','light','system'].includes(v.theme)&&typeof v.hideAmounts==='boolean'&&typeof v.hideNavLabels==='boolean'&&Number.isInteger(v.recent)&&v.recent>=1&&v.recent<=10&&typeof v.reduceMotion==='boolean'&&(v.cardShadows===undefined||typeof v.cardShadows==='boolean')&&(v.hideNavOnScroll===undefined||typeof v.hideNavOnScroll==='boolean');
}
export function stableUi(p:Legacy):UiProfile{
 const v=p.uiProfile;
 if(validUiProfile(v))return {version:1,theme:v.theme,hideAmounts:v.hideAmounts,hideNavLabels:v.hideNavLabels,recent:v.recent,reduceMotion:v.reduceMotion,...(v.cardShadows===undefined?{}:{cardShadows:v.cardShadows}),...(v.hideNavOnScroll===undefined?{}:{hideNavOnScroll:v.hideNavOnScroll})};
 return {version:1,theme:p.lightTheme?'light':'dark',hideAmounts:!!p.hideAmounts,hideNavLabels:!!p.hideNavLabels,recent:Number.isInteger(p.transLimit)&&p.transLimit!>=1&&p.transLimit!<=10?p.transLimit!:5,reduceMotion:false};
}
export function accentColor(light:boolean){return light?'#4338ca':'#818cf8';}
/** Explicit contextual links win; otherwise preserve the current account. */
export function routeScope(previous:string|null|undefined,explicit?:string|null):string|null|undefined{return explicit!==undefined?explicit:previous;}
