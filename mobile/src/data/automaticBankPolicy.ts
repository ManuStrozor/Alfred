import type {BankConnection} from './bankSync.ts';
/** Conservative, explicit personal Android application identifiers. Never
 * discover arbitrary installed apps or guess an institution by substring. */
export const OFFICIAL_BANK_PACKAGES=['com.revolut.revolut','de.traderepublic.app','fr.lcl.android.customerarea'] as const;
const aliases:Readonly<Record<string,typeof OFFICIAL_BANK_PACKAGES[number]>>={
 'revolut':'com.revolut.revolut','revolut bank':'com.revolut.revolut','revolut bank uab':'com.revolut.revolut',
 'trade republic':'de.traderepublic.app','trade republic bank':'de.traderepublic.app','trade republic bank gmbh':'de.traderepublic.app',
 'lcl':'fr.lcl.android.customerarea','lcl - le credit lyonnais':'fr.lcl.android.customerarea','lcl - credit lyonnais':'fr.lcl.android.customerarea','credit lyonnais':'fr.lcl.android.customerarea','le credit lyonnais':'fr.lcl.android.customerarea',
};
export function officialBankPackage(name:string){const normalized=name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');return Object.hasOwn(aliases,normalized)?aliases[normalized]:undefined;}
export type AutomaticBankSelection={institution:string;packageId:string};
export type AutomaticBankState={enabled:boolean;access:boolean;installed:string[];selections:AutomaticBankSelection[]};
export const automaticBankDisabled:AutomaticBankState={enabled:false,access:false,installed:[],selections:[]};
export function automaticBankStateValid(raw:unknown):raw is AutomaticBankState{
 if(!raw||typeof raw!=='object')return false;const v=raw as AutomaticBankState;
 return typeof v.enabled==='boolean'&&typeof v.access==='boolean'&&Array.isArray(v.installed)&&v.installed.every(x=>OFFICIAL_BANK_PACKAGES.includes(x as typeof OFFICIAL_BANK_PACKAGES[number]))&&Array.isArray(v.selections)&&v.selections.length<=12&&v.selections.every(x=>!!x&&typeof x.institution==='string'&&x.institution.length<=180&&officialBankPackage(x.institution)===x.packageId)&&new Set(v.selections.map(x=>x.institution)).size===v.selections.length;
}
export function availableAutomaticBank(connection:BankConnection,state:AutomaticBankState,now=Date.now()){
 const pkg=officialBankPackage(connection.institution);
 if(connection.status!=='active'||connection.until<=now)return {packageId:pkg,reason:'Autorisation bancaire à renouveler.'};
 if(!connection.accounts.length)return {packageId:pkg,reason:'Aucun compte bancaire disponible.'};
 if(!pkg)return {reason:'Application bancaire non reconnue.'};
 if(!state.installed.includes(pkg))return {packageId:pkg,reason:'Application bancaire non installée.'};
 return {packageId:pkg};
}
export function selectedNotificationBanks(connections:readonly BankConnection[],state:AutomaticBankState,packageIds:readonly string[],now=Date.now()){
 if(!state.enabled||!state.access)return [];
 const signals=new Set(packageIds);return connections.filter(b=>{const mapping=availableAutomaticBank(b,state,now);return !!mapping.packageId&&!mapping.reason&&signals.has(mapping.packageId)&&state.selections.some(s=>s.institution===b.institution&&s.packageId===mapping.packageId);});
}
