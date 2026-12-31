import type {ringSegments} from './chartRing.ts';

/** Only the painted geometry is interpolated. No intermediate financial value
 * is constructed, persisted or used for hit testing. Ordered slots conserve
 * angular allocation even when the detail level contains different IDs. */
export type RingArc=Omit<ReturnType<typeof ringSegments>[number],'amount'>;
export const RING_TRANSITION_MS=520;
export const easeRing=(t:number)=>{const x=Math.max(0,Math.min(1,t));return x*x*(3-2*x)};
const mix=(from:number,to:number,t:number)=>from+(to-from)*t;
function rgb(color:string){
 const short=/^#([0-9a-f]{3})$/i.exec(color);
 const hex=short?'#'+[...short[1]!].map(c=>c+c).join(''):color;
 if(!/^#[0-9a-f]{6}$/i.test(hex))return null;
 return [parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)];
}
export function ringColor(from:string,to:string,t:number){
 const a=rgb(from),b=rgb(to);
 if(!a||!b)return t<.5?from:to;
 return '#'+a.map((v,i)=>Math.round(mix(v,b[i]!,t)).toString(16).padStart(2,'0')).join('');
}
export function morphRing(from:readonly RingArc[],to:readonly RingArc[],progress:number):RingArc[]{
 const t=easeRing(progress);
 // Exact endpoints, including full-circle and empty state. All geometry and
 // gaps agree with the static chart once touch handling becomes available.
 if(t===0)return [...from];if(t===1)return [...to];
 const circumference=from[0]?.circumference??to[0]?.circumference??0;
 if(!circumference)return [];
 const arcs:RingArc[]=[];let cursor=0;
 for(let i=0;i<Math.max(from.length,to.length);i++){
  const a=from[i],b=to[i],id=b?.id??a?.id??String(i);
  const span=Math.min(Math.max(0,circumference-cursor),mix(a?.span??0,b?.span??0,t)),start=cursor;cursor+=span;
  if(span<=0)continue;
  const full=span>=circumference-1e-6&&Math.max(from.length,to.length)===1;
  const width=full?mix(a?.width??0,b?.width??0,t):Math.min(span*.48,mix(a?.width??0,b?.width??0,t));
  const gap=(x:RingArc|undefined)=>x&&!x.full?Math.max(0,x.span-x.length-x.width):0;
  const space=full?0:Math.min(Math.max(0,span-width),span*.2,mix(gap(a),gap(b),t));
  const length=full?circumference:Math.max(0,span-space-width);
  if(width<=0||length<=0)continue;
  const color=ringColor(a?.color??b!.color,b?.color??a!.color,t);
  arcs.push({id,color,span,start,length,offset:-(start+(space+width)/2),width,circumference,full});
 }
 return arcs;
}
export function shouldAnimateRing(previous:string|undefined,next:string|undefined,reduced:boolean){
 return !reduced&&previous!==undefined&&next!==undefined&&previous!==next;
}
export type RingCentre={label:string;amount:number;caption:string;back:boolean};
export type RingFrame={arcs:readonly RingArc[];centre:RingCentre;opacity:number;trackOpacity:number;running:boolean};
export const staticRing=(arcs:readonly RingArc[],centre:RingCentre):RingFrame=>({arcs,centre,opacity:1,trackOpacity:arcs.length?0:1,running:false});
const sameCentre=(a:RingCentre,b:RingCentre)=>a.label===b.label&&a.amount===b.amount&&a.caption===b.caption&&a.back===b.back;
export function ringFrame(from:RingFrame,to:RingFrame,progress:number):RingFrame{
 const t=Math.max(0,Math.min(1,progress));if(t===1)return to;
 const same=sameCentre(from.centre,to.centre);
 const centre=same||t<.5?from.centre:to.centre;
 const opacity=same?mix(from.opacity,1,easeRing(t)):t<.5?from.opacity*(1-easeRing(t*2)):easeRing((t-.5)*2);
 return {arcs:morphRing(from.arcs,to.arcs,t),centre,opacity,trackOpacity:mix(from.trackOpacity,to.trackOpacity,easeRing(t)),running:true};
}
