import {NativeModules,Platform} from 'react-native';
import {automaticBankDisabled,automaticBankStateValid,type AutomaticBankState,type AutomaticBankSelection} from './automaticBankPolicy';
type Module={state:()=>Promise<unknown>;configure:(enabled:boolean,selections:string)=>Promise<unknown>;openSettings:()=>Promise<boolean>;remove:(institution:string)=>Promise<boolean>;clear:()=>Promise<boolean>};
const native=Platform.OS==='android'?NativeModules.AlfredBankNotification as Module|undefined:undefined;
export const automaticBankAvailable=!!native;
function validated(value:unknown):AutomaticBankState{if(!automaticBankStateValid(value))throw Error('État de synchronisation automatique non vérifié.');return value;}
export async function automaticBankState(){return native?validated(await native.state()):automaticBankDisabled;}
export async function configureAutomaticBanks(enabled:boolean,selections:AutomaticBankSelection[]){if(!native)throw Error('Synchronisation automatique indisponible.');return validated(await native.configure(enabled,JSON.stringify(selections)));}
export async function openBankNotificationAccess(){if(!native||!await native.openSettings())throw Error('Impossible d’ouvrir les paramètres Android.');}
export async function clearAutomaticBankSelection(){if(native&&!await native.clear())throw Error('Impossible de désactiver la synchronisation automatique.');}
export async function removeAutomaticBankSelection(institution:string){if(native&&!await native.remove(institution))throw Error('Impossible de retirer le réglage de synchronisation automatique.');}
