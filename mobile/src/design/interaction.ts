/** A simulation always uses exactly one eligible account. Multiple accounts
 * require an explicit choice; one sole account is unambiguous. */
export const estimateAccount=(selectable:string[],selected:string|null):string|null => selected&&selectable.includes(selected)?selected:selectable.length===1?selectable[0]!:null;
/** A persistent progress message is managed by the caller, not auto-dismissed. */
export const importantAlert=(message:string)=>/autorisation|indisponible|à vérifier|impossible|échec|refus|stockage|détails dans banques connectées/i.test(message);
export const toastTimeout=(kind:'notice'|'warning'|'error'|'progress',important=false):number|null=>kind==='error'?(important?null:7000):kind==='notice'?3500:null;

/** undefined means no deliberate choice yet; null represents Tous les comptes. */
export function accountScope(ids:string[],mainId:string|undefined,choice:string|null|undefined):string|null{
 if(choice===null)return null;
 if(choice!==undefined&&ids.includes(choice))return choice;
 return mainId&&ids.includes(mainId)?mainId:ids[0]??null;
}
export function pocketSubtitle(pockets:readonly {name:string}[]):string|null{
 return pockets.length===0?null:pockets.length===1?pockets[0]!.name:pockets.length+' pochettes';
}
