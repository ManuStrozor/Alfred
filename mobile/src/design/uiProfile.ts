/** Presentation preferences only. Legacy version-1 profiles carried extra
 * layout fields; read the recognized settings and ignore the rest. */
export type PocketSort='completed-last'|'original'|'completed-first';
export const pocketSortChoices:{value:PocketSort;label:string}[]=[
 {value:'completed-last',label:'Terminées en dernier'},
 {value:'original',label:'Ordre personnalisé'},
 {value:'completed-first',label:'Terminées en premier'},
];
export function validPocketSort(value:unknown):value is PocketSort{return pocketSortChoices.some(x=>x.value===value);}
export type PocketOrders=Record<string,string[]>;
const validOrderId=(id:unknown):id is string=>typeof id==='string'&&id.length>0&&id.length<400;
function validOrderList(x:unknown):x is string[]{return Array.isArray(x)&&Array.from(x).every(validOrderId)&&new Set(x).size===x.length;}
export function validPocketOrders(x:unknown):x is PocketOrders{return !!x&&typeof x==='object'&&!Array.isArray(x)&&Object.entries(x).every(([id,order])=>validOrderId(id)&&validOrderList(order));}
/** An invalid account entry cannot reset unrelated account orders or theme. */
export function readablePocketOrders(x:unknown):PocketOrders|undefined{
 if(!x||typeof x!=='object'||Array.isArray(x))return undefined;
 return Object.fromEntries(Object.entries(x).filter(([id,order])=>validOrderId(id)&&validOrderList(order)).map(([id,order])=>[id,[...(order as string[])]]));
}
export function pocketOrderFor(orders:PocketOrders|undefined,accountId:string):readonly string[]{return orders&&Object.prototype.hasOwnProperty.call(orders,accountId)?orders[accountId]!:[];}
export type UiProfile={version:1;theme:'dark'|'light'|'system';hideAmounts:boolean;hideNavLabels:boolean;recent:number;reduceMotion:boolean;cardShadows?:boolean;hideNavOnScroll?:boolean;pocketSort?:PocketSort;pocketOrder?:PocketOrders};
type Legacy={lightTheme?:boolean;hideAmounts?:boolean;hideNavLabels?:boolean;transLimit?:number;uiProfile?:unknown};
export function validUiProfile(x:unknown):x is UiProfile{
 if(!x||typeof x!=='object'||Array.isArray(x))return false;
 const v=x as UiProfile;
 return v.version===1&&['dark','light','system'].includes(v.theme)&&typeof v.hideAmounts==='boolean'&&typeof v.hideNavLabels==='boolean'&&Number.isInteger(v.recent)&&v.recent>=1&&v.recent<=10&&typeof v.reduceMotion==='boolean'&&(v.cardShadows===undefined||typeof v.cardShadows==='boolean')&&(v.hideNavOnScroll===undefined||typeof v.hideNavOnScroll==='boolean')&&(v.pocketSort===undefined||validPocketSort(v.pocketSort))&&(v.pocketOrder===undefined||validPocketOrders(v.pocketOrder));
}
/** Read invalid/unknown sort values as the default without discarding valid
 * existing preferences (e.g. a newer app may introduce another sort mode).
 * The write path still demands a fully valid profile. */
export function readableUiProfile(x:unknown):UiProfile|undefined{
 if(validUiProfile(x))return x;
 if(x&&typeof x==='object'&&!Array.isArray(x)){
  const prior={...x} as Record<string,unknown>;
  if(!validPocketSort(prior.pocketSort))delete prior.pocketSort;
  if(prior.pocketOrder!==undefined&&!validPocketOrders(prior.pocketOrder)){const cleaned=readablePocketOrders(prior.pocketOrder);if(cleaned===undefined)delete prior.pocketOrder;else prior.pocketOrder=cleaned;}
  if(validUiProfile(prior))return prior;
 }
 return undefined;
}
export function stableUi(p:Legacy):UiProfile{
 const v=readableUiProfile(p.uiProfile);
 if(v)return {version:1,theme:v.theme,hideAmounts:v.hideAmounts,hideNavLabels:v.hideNavLabels,recent:v.recent,reduceMotion:v.reduceMotion,...(v.cardShadows===undefined?{}:{cardShadows:v.cardShadows}),...(v.hideNavOnScroll===undefined?{}:{hideNavOnScroll:v.hideNavOnScroll}),...(v.pocketSort===undefined?{}:{pocketSort:v.pocketSort}),...(v.pocketOrder===undefined?{}:{pocketOrder:readablePocketOrders(v.pocketOrder)})};
 return {version:1,theme:p.lightTheme?'light':'dark',hideAmounts:!!p.hideAmounts,hideNavLabels:!!p.hideNavLabels,recent:Number.isInteger(p.transLimit)&&p.transLimit!>=1&&p.transLimit!<=10?p.transLimit!:5,reduceMotion:false};
}
export function accentColor(light:boolean){return light?'#4338ca':'#818cf8';}
/** Explicit contextual links win; otherwise preserve the current account. */
export function routeScope(previous:string|null|undefined,explicit?:string|null):string|null|undefined{return explicit!==undefined?explicit:previous;}
