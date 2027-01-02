/** Remove obsolete IDs in the same repository transaction as deleting their
 * owner. Corrupted/old preference objects never prevent a legitimate deletion. */
export function withoutRhythmSource(json:string|null,kind:'account'|'pocket',id:string):string|undefined{
 try{
  const prefs=JSON.parse(json??'{}'),map=prefs?.accountRhythmPockets;
  if(!map||typeof map!=='object'||Array.isArray(map))return undefined;
  const prior=Object.entries(map),next=prior.filter(([a,p])=>kind==='account'?a!==id:p!==id);
  if(next.length===prior.length)return undefined;
  return JSON.stringify({...prefs,accountRhythmPockets:Object.fromEntries(next)});
 }catch{return undefined;}
}
