import * as SecureStore from 'expo-secure-store';
import {normalizeBrands,type BankBrands} from '../design/bankBrands';
import {validBankReturn,type BankReturn} from './bankReturn';
import {bankFetch,BANK_RPC_TIMEOUT_MS} from './privateBankTransport';
const returnSlot='alfred.bank.return.v1';
export async function savedBankReturn(origin:string):Promise<BankReturn|null>{const value=await SecureStore.getItemAsync(returnSlot);if(!value)return null;const item=JSON.parse(value);return validBankReturn(item,origin)?item:null;}
export async function saveBankReturn(item:BankReturn){if(!validBankReturn(item,item.origin))throw Error('Retour bancaire incompatible.');await SecureStore.setItemAsync(returnSlot,JSON.stringify(item));}
export const clearBankReturn=()=>SecureStore.deleteItemAsync(returnSlot);
const slot='alfred.bank.private.v1',brandSlot='alfred.bank.brands.v1';
export async function savedBankBrands():Promise<BankBrands>{try{return normalizeBrands(JSON.parse(await SecureStore.getItemAsync(brandSlot)??'{}'));}catch{return {};}}
export async function saveBankBrands(brands:BankBrands){await SecureStore.setItemAsync(brandSlot,JSON.stringify(normalizeBrands(brands)));}
export type Pair={origin:string;token:string};
export function originOK(v:string){try{const u=new URL(v);return u.protocol==='https:'&&u.href===u.origin+'/'&&/^[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(u.hostname)&&!u.port;}catch{return false;}}
const valid=(p:Pair)=>originOK(p.origin)&&/^[A-Za-z0-9_-]{43}$/.test(p.token);
export async function savedPair():Promise<Pair|null>{const v=await SecureStore.getItemAsync(slot);if(!v)return null;const p=JSON.parse(v);return valid(p)?p:null;}
export async function savePair(p:Pair){if(!valid(p))throw Error('Adresse ou clé d’appairage incorrecte.');await SecureStore.setItemAsync(slot,JSON.stringify(p));}
export const forget=async()=>{await clearBankReturn();await SecureStore.deleteItemAsync(slot);await SecureStore.deleteItemAsync(brandSlot).catch(()=>{});};
const errors:Record<string,string>={TIMEOUT:'Délai de lecture bancaire dépassé. Aucun import de ce relevé.',SESSION_UNKNOWN:'Résultat du consentement incertain. Vérifie ou révoque-le auprès de ta banque avant de recommencer.',OBSERVATION_CRYPTO:'Empreinte de rapprochement indisponible sur le service.' ,NOT_PRODUCTION:'L’application Enable Banking doit être active en production (lecture AIS).',CALLBACK_MISSING:'Ajoute l’adresse de retour dans ton application Enable Banking.',CONFIG:'Le service du propriétaire n’est pas encore configuré.',REVOKE_FIRST:'Cette banque est déjà connectée. Renouvelle son autorisation.',BANK_LIMIT:'Limite de douze banques connectées.',PENDING:'Une connexion est déjà en cours. Termine-la ou annule-la.',ACCOUNT_NOT_LINKED:'Aucun compte autorisé en euros. Ajoute le compte dans les comptes liés de ton application Enable Banking, puis renouvelle cette banque.',BALANCE:'Aucun solde courant compatible et non ambigu.',REFERENCE:'La banque ne donne pas de référence stable pour ces opérations.',NO_SESSION:'Le consentement bancaire a expiré.',RANGE:'Dates bancaires incompatibles. Dernier solde conservé.',VOLUME:'Trop d’opérations pour une lecture complète. Choisis une période plus courte, aucun import partiel.',PAGE:'Relevé incomplet ou pagination incohérente. Aucun import partiel.',PROVIDER_422:'La banque a refusé la période. Vérifie les dates ou renouvelle ton consentement si nécessaire. Aucun import.',PROVIDER_429:'Limite de lecture bancaire atteinte. Aucun import; attends avant de réessayer.',PROVIDER_403:'Accès refusé par la banque. Vérifie le consentement, aucun import.'};
export async function rpc(p:Pair,action:'banks'|'status'|'finish'|'begin'|'sync'|'history'|'revoke'|'cancel',arg:object={},timeoutMs=BANK_RPC_TIMEOUT_MS){
 if(!valid(p))throw Error('Adresse ou clé d’appairage incorrecte.');
 const uncertain=['finish','begin','revoke','cancel'].includes(action);
 let resp:Awaited<ReturnType<typeof bankFetch>>;
 try{
  resp=await bankFetch(new URL(p.origin).origin+'/api/'+action,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+p.token,'Content-Type':'application/json'},body:JSON.stringify(arg)},timeoutMs);
 }catch(e){
  const code=e instanceof Error?e.message:'NETWORK';
  if(uncertain)throw Error('Résultat de la demande bancaire non confirmé. Vérifie les connexions avant de recommencer. ('+code+')');
  throw Error((errors[code]??'Lecture bancaire indisponible. Aucun import de ce relevé.')+' ('+code+')');
 }
 if(resp.status===401)throw Error('Appairage refusé : vérifie la clé propriétaire.');
 if(!resp.ok){const e=resp.data??{};if(e?.error==='BALANCE'&&Array.isArray(e.balanceTypes))throw Error(errors.BALANCE+' Types : '+e.balanceTypes.filter((x:unknown)=>typeof x==='string'&&/^[A-Z]{4,7}$/.test(x)).join(', ')+'.');const code=typeof e?.error==='string'&&/^[A-Z_]{1,34}(?:\d{3})?$/.test(e.error)?e.error:'INCONNU';const phase=['balances','transactions','sessions','banks','auth','application'].includes(e?.phase)?e.phase:null;throw Error((uncertain&&code==='TIMEOUT'?'Résultat de la demande bancaire non confirmé. Vérifie les connexions avant de recommencer.':(Object.hasOwn(errors,code)?errors[code]:undefined)||'Service indisponible ou lecture refusée. Le budget n’a pas changé.')+' (HTTP '+resp.status+(phase?' · '+phase:'')+' · '+code+')');}
 return resp.data;
}
