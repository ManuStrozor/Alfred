import * as SecureStore from 'expo-secure-store';
import {validBankReturn,type BankReturn} from './bankReturn';
const returnSlot='alfred.bank.return.v1';
export async function savedBankReturn(origin:string):Promise<BankReturn|null>{const value=await SecureStore.getItemAsync(returnSlot);if(!value)return null;const item=JSON.parse(value);return validBankReturn(item,origin)?item:null;}
export async function saveBankReturn(item:BankReturn){if(!validBankReturn(item,item.origin))throw Error('Retour bancaire incompatible.');await SecureStore.setItemAsync(returnSlot,JSON.stringify(item));}
export const clearBankReturn=()=>SecureStore.deleteItemAsync(returnSlot);
const slot='alfred.bank.private.v1';
export type Pair={origin:string;token:string};
export function originOK(v:string){try{const u=new URL(v);return u.protocol==='https:'&&u.href===u.origin+'/'&&/^[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(u.hostname)&&!u.port;}catch{return false;}}
const valid=(p:Pair)=>originOK(p.origin)&&/^[A-Za-z0-9_-]{43}$/.test(p.token);
export async function savedPair():Promise<Pair|null>{const v=await SecureStore.getItemAsync(slot);if(!v)return null;const p=JSON.parse(v);return valid(p)?p:null;}
export async function savePair(p:Pair){if(!valid(p))throw Error('Adresse ou clé d’appairage incorrecte.');await SecureStore.setItemAsync(slot,JSON.stringify(p));}
export const forget=async()=>{await clearBankReturn();await SecureStore.deleteItemAsync(slot);};
const errors:Record<string,string>={NOT_PRODUCTION:'L’application Enable Banking doit être active en production (lecture AIS).',CALLBACK_MISSING:'Ajoute l’adresse de retour dans ton application Enable Banking.',CONFIG:'Le service du propriétaire n’est pas encore configuré.',REVOKE_FIRST:'Cette banque est déjà connectée. Renouvelle son autorisation.',BANK_LIMIT:'Limite de douze banques connectées.',PENDING:'Une connexion est déjà en cours. Termine-la ou annule-la.',ACCOUNT_NOT_LINKED:'Aucun compte autorisé en euros. Ajoute le compte dans les comptes liés de ton application Enable Banking, puis renouvelle cette banque.',BALANCE:'Aucun solde courant compatible et non ambigu.',REFERENCE:'La banque ne donne pas de référence stable pour ces opérations.',NO_SESSION:'Le consentement bancaire a expiré.',RANGE:'Dates bancaires incompatibles. Dernier solde conservé.',VOLUME:'Trop d’opérations pour une lecture complète. Choisis une période plus courte, aucun import partiel.',PAGE:'Relevé incomplet ou pagination incohérente. Aucun import partiel.',PROVIDER_422:'La banque a refusé la période. Vérifie les dates ou renouvelle ton consentement si nécessaire. Aucun import.',PROVIDER_429:'Limite de lecture bancaire atteinte. Aucun import; attends avant de réessayer.',PROVIDER_403:'Accès refusé par la banque. Vérifie le consentement, aucun import.'};
export async function rpc(p:Pair,action:'banks'|'status'|'finish'|'begin'|'sync'|'history'|'revoke'|'cancel',arg:object={}){
 if(!valid(p))throw Error('Adresse ou clé d’appairage incorrecte.');
 const resp=await fetch(new URL(p.origin).origin+'/api/'+action,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+p.token,'Content-Type':'application/json'},body:JSON.stringify(arg)});
 if(resp.status===401)throw Error('Appairage refusé : vérifie la clé propriétaire.');if(!resp.ok){const e=await resp.json().catch(()=>({}));if(e?.error==='BALANCE'&&Array.isArray(e.balanceTypes))throw Error(errors.BALANCE+' Types : '+e.balanceTypes.filter((x:unknown)=>typeof x==='string'&&/^[A-Z]{4,7}$/.test(x)).join(', ')+'.');throw Error(errors[e?.error]||'Service indisponible ou lecture refusée. Le budget n’a pas changé.');}return resp.json();
}
