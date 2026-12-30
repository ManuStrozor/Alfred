/** Fractional account coordinates, not physical pixels; a single gesture owner. */
export type SyncFrame={from:string;to:string;fraction:number;settled:boolean};
type Listener=(frame:SyncFrame)=>void;
export function frameAt(ids:readonly string[],position:number,settled=false):SyncFrame|null{
 if(!ids.length)return null;
 const n=Math.max(0,Math.min(ids.length-1,Number.isFinite(position)?position:0));
 const from=ids[Math.floor(n)]!,to=ids[Math.ceil(n)]!;
 return {from,to,fraction:n-Math.floor(n),settled};
}
export function framePosition(ids:readonly string[],frame:SyncFrame):number|null{
 const a=ids.indexOf(frame.from),b=ids.indexOf(frame.to);
 if(a<0&&b<0)return null;
 if(a<0)return b;if(b<0)return a;
 return a+(b-a)*frame.fraction;
}
export function createCarouselSync(){
 let owner:object|null=null;
 const listeners=new Map<object,Listener>();
 return {
  claim(id:object){owner=id;},
  owns(id:object){return owner===id;},
  subscribe(id:object,fn:Listener){listeners.set(id,fn);return ()=>{listeners.delete(id);if(owner===id)owner=null;};},
  emit(id:object,frame:SyncFrame|null){if(owner!==id||!frame)return;for(const [key,fn] of listeners)if(key!==id)fn(frame);if(frame.settled)owner=null;}
 };
}
export type CarouselSync=ReturnType<typeof createCarouselSync>;
