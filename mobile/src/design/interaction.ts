/** A persistent progress message is managed by the caller, not auto-dismissed. */
export const importantAlert=(message:string)=>/autorisation|indisponible|à vérifier|impossible|échec|refus|stockage|détails dans banques connectées/i.test(message);
export const toastTimeout=(kind:'notice'|'warning'|'error'|'progress',important=false):number|null=>kind==='error'?(important?null:7000):kind==='notice'?3500:null;

/** Choose only an existing individual account. A legacy null selection is
 * treated like an unset preference, never an aggregate page. */
export function accountScope(ids:string[],mainId:string|undefined,choice:string|null|undefined):string|null{
 if(choice!=null&&ids.includes(choice))return choice;
 return mainId&&ids.includes(mainId)?mainId:ids[0]??null;
}
export function pocketSubtitle(pockets:readonly {name:string}[]):string|null{
 return pockets.length===0?null:pockets.length===1?pockets[0]!.name:pockets.length+' pochettes';
}
