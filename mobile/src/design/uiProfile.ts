/** Versioned presentation-only preferences. No account IDs or financial rules. */
export const homeIds=['budget','donut','accounts','savings','recent','summary','projection'] as const;
export type HomeId=typeof homeIds[number];
export const homeNames:Record<HomeId,string>={budget:'Budget et météo',donut:'Répartition',accounts:'Mes comptes',savings:'Épargne réelle',recent:'Transactions récentes',summary:'Synthèse',projection:'Prévisionnel'};
export const navIds=['home','estimate','forecast','pockets','operations','accounts','plans'] as const;
export type NavId=typeof navIds[number];
export const navNames:Record<NavId,string>={home:'Budget',estimate:'Estimer',forecast:'Analyse',pockets:'Pochettes',operations:'Opérations',accounts:'Comptes',plans:'Prévisions'};
export const presets=['current','essential','analytic','custom'] as const;
export type Preset=typeof presets[number];
export const presetNames:Record<Preset,string>={current:'Alfred actuel',essential:'Essentiel',analytic:'Analytique',custom:'Sur mesure'};
export type HomeBlock={id:HomeId;visible:boolean;collapsed:boolean};
export type UiProfile={version:1;preset:Preset;blocks:HomeBlock[];nav:NavId[];start:NavId;theme:'dark'|'light'|'system';density:'normal'|'compact'|'airy';accent:'indigo'|'teal'|'blue';hideAmounts:boolean;hideNavLabels:boolean;recent:number;reduceMotion:boolean;scope:'shared'|'main'|'all'};
type Legacy={lightTheme?:boolean;hideAmounts?:boolean;hideNavLabels?:boolean;transLimit?:number};
const choice=<T extends string>(x:unknown,values:readonly T[]):x is T=>typeof x==='string'&&values.includes(x as T);
const defaultBlocks=(order:HomeId[],visible:HomeId[],fold:HomeId[]=[])=>[...order,...homeIds.filter(x=>!order.includes(x))].map(id=>({id,visible:visible.includes(id),collapsed:fold.includes(id)}));
export function uiPreset(preset:Exclude<Preset,'custom'>,legacy:Legacy={}):UiProfile{
 const p:UiProfile={version:1,preset,blocks:defaultBlocks(['budget','donut','accounts','savings','recent'],['budget','donut','accounts','savings','recent']),nav:['home','estimate','forecast'],start:'home',theme:legacy.lightTheme?'light':'dark',density:'normal',accent:'indigo',hideAmounts:!!legacy.hideAmounts,hideNavLabels:!!legacy.hideNavLabels,recent:legacy.transLimit??5,reduceMotion:false,scope:'shared'};
 if(preset==='essential')return {...p,blocks:defaultBlocks(['budget','accounts','savings','recent','donut'],['budget','accounts','savings','recent']),nav:['home','operations','estimate'],recent:3,density:'compact'};
 if(preset==='analytic')return {...p,blocks:defaultBlocks(['budget','donut','summary','projection','accounts','savings','recent'],[...homeIds],['projection']),nav:['home','forecast','operations'],density:'normal'};
 return p;
}
export function validUiProfile(x:unknown):x is UiProfile{
 if(!x||typeof x!=='object'||Array.isArray(x))return false;
 const v=x as UiProfile;
 return v.version===1&&choice(v.preset,presets)&&Array.isArray(v.blocks)&&v.blocks.length===homeIds.length&&v.blocks.every(b=>!!b&&choice(b.id,homeIds)&&typeof b.visible==='boolean'&&typeof b.collapsed==='boolean')&&new Set(v.blocks.map(b=>b.id)).size===homeIds.length&&v.blocks.some(b=>b.id==='budget'&&b.visible&&!b.collapsed)&&Array.isArray(v.nav)&&v.nav.length>=2&&v.nav.length<=3&&v.nav.every(n=>choice(n,navIds))&&new Set(v.nav).size===v.nav.length&&v.nav.includes('home')&&choice(v.start,navIds)&&choice(v.theme,['dark','light','system'])&&choice(v.density,['normal','compact','airy'])&&choice(v.accent,['indigo','teal','blue'])&&typeof v.hideAmounts==='boolean'&&typeof v.hideNavLabels==='boolean'&&Number.isInteger(v.recent)&&v.recent>=1&&v.recent<=10&&typeof v.reduceMotion==='boolean'&&choice(v.scope,['shared','main','all']);
}
export function effectiveUi(p:Legacy&{uiProfile?:unknown}):UiProfile{return validUiProfile(p.uiProfile)?p.uiProfile:uiPreset('current',p);}
export function customize(p:UiProfile,patch:Partial<Omit<UiProfile,'version'|'preset'>>):UiProfile{const v:UiProfile={...p,...patch,preset:'custom'};return validUiProfile(v)?v:p;}
export function moveItem<T>(items:readonly T[],index:number,direction:-1|1):T[]{const to=index+direction,out=[...items];if(index>=0&&index<out.length&&to>=0&&to<out.length)[out[index],out[to]]=[out[to]!,out[index]!];return out;}
export function accentColor(accent:UiProfile['accent'],light:boolean){return accent==='teal'?light?'#0f766e':'#2dd4bf':accent==='blue'?light?'#1d4ed8':'#60a5fa':light?'#4338ca':'#818cf8';}
export function routeScope(mode:UiProfile['scope'],previous:string|null|undefined,explicit?:string|null):string|null|undefined{return explicit!==undefined?explicit:mode==='main'?undefined:mode==='all'?null:previous;}

/** Fixed navigation and home, retaining simple presentation preferences from old profiles. */
export function stableUi(p:Legacy&{uiProfile?:unknown}):UiProfile{const previous=effectiveUi(p);return {...uiPreset('current',{hideAmounts:previous.hideAmounts}),nav:['home','pockets','forecast'],theme:previous.theme,hideAmounts:previous.hideAmounts,hideNavLabels:previous.hideNavLabels,recent:previous.recent,reduceMotion:previous.reduceMotion};}
