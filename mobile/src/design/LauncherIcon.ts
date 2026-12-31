import {NativeModules,Platform} from 'react-native';
import type {ImageSourcePropType} from 'react-native';

export type LauncherIconId='original'|'mono'|'dark'|'light'|'ocean'|'violet'|'forest';
type IconOption={id:LauncherIconId;label:string;image:ImageSourcePropType};
export const launcherIconOptions:ReadonlyArray<IconOption>=[
 {id:'original',label:'Originale',image:require('../../assets/alfred-icon.png')},
 {id:'mono',label:'Monochrome',image:require('../../assets/launcher/mono.png')},
 {id:'dark',label:'Sombre',image:require('../../assets/launcher/dark.png')},
 {id:'light',label:'Claire',image:require('../../assets/launcher/light.png')},
 {id:'ocean',label:'Océan',image:require('../../assets/launcher/ocean.png')},
 {id:'violet',label:'Violet',image:require('../../assets/launcher/violet.png')},
 {id:'forest',label:'Forêt',image:require('../../assets/launcher/forest.png')},
];
type Module={getLauncherIcon:()=>Promise<unknown>;setLauncherIcon:(id:LauncherIconId)=>Promise<void>};
const native=Platform.OS==='android'?NativeModules.AlfredLauncherIcon as Module|undefined:undefined;
export const launcherIconAvailable=!!native&&typeof native.getLauncherIcon==='function'&&typeof native.setLauncherIcon==='function';
const known=(value:unknown):value is LauncherIconId=>launcherIconOptions.some(option=>option.id===value);
export async function getLauncherIcon():Promise<LauncherIconId>{
 if(!launcherIconAvailable||!native)throw Error('Le changement d’icône nécessite Alfred pour Android.');
 const id=await native.getLauncherIcon();
 if(!known(id))throw Error('L’icône du lanceur n’a pas pu être vérifiée.');
 return id;
}
export async function setLauncherIcon(id:LauncherIconId):Promise<void>{
 if(!launcherIconAvailable||!native)throw Error('Le changement d’icône nécessite Alfred pour Android.');
 if(!known(id))throw Error('Cette icône n’est pas disponible.');
 await native.setLauncherIcon(id);
}
