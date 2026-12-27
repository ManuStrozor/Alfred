/** A simulation always uses exactly one eligible account. Multiple accounts
 * require an explicit choice; one sole account is unambiguous. */
export const estimateAccount=(selectable:string[],selected:string|null):string|null => selected&&selectable.includes(selected)?selected:selectable.length===1?selectable[0]!:null;
/** A persistent progress message is managed by the caller, not auto-dismissed. */
export const toastTimeout=(kind:'notice'|'error'|'progress'):number|null=>kind==='error'?7000:kind==='notice'?3500:null;
