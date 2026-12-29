/** Ordered in-memory presentation only: updates never reorder layers or invoke actions. */
export function createSheetStack<T extends {id:number}>(){
 let entries:T[]=[];
 const listeners=new Set<()=>void>();const emit=()=>listeners.forEach(fn=>fn());
 return {
  subscribe:(fn:()=>void)=>{listeners.add(fn);return ()=>{listeners.delete(fn)}},
  snapshot:()=>entries,
  put:(entry:T)=>{const index=entries.findIndex(e=>e.id===entry.id);entries=index<0?[...entries,entry]:entries.map(e=>e.id===entry.id?entry:e);emit()},
  drop:(id:number)=>{if(entries.some(e=>e.id===id)){entries=entries.filter(e=>e.id!==id);emit()}}
 };
}
