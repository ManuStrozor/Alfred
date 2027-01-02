/** Animation lifecycle shared by all modal sheets. One driver per Animated.Value;
 * callbacks from an interrupted/hidden/unmounted sheet cannot dismiss another layer. */
export const SHEET_NATIVE_DRIVER=true;
/** The sheet can occupy 88% of the viewport, including tall devices. A
 * viewport-height translation moves the entire surface out of view. */
export function sheetOffscreenDistance(height:number){return Number.isFinite(height)&&height>0?Math.ceil(height):700;}
/** The hit strip is wide; capture only a single downward, mostly vertical gesture. */
export function sheetWantsDrag(dx:number,dy:number,touches:number){return touches===1&&dy>=4&&dy>=Math.abs(dx)*.9;}
export function sheetShouldDismiss(dy:number,vy:number){return dy>=52||(dy>=24&&vy>=.65);}
type MotionKind='open'|'settle'|'close';
type Driver={stop:()=>void;move:(y:number)=>void;animate:(kind:MotionKind,complete:(finished:boolean)=>void)=>void};
type Policy={isTop:()=>boolean;dismissible:()=>boolean;close:()=>void;beforeDismiss?:()=>boolean|Promise<boolean>};
type Phase='hidden'|'opening'|'idle'|'dragging'|'settling'|'preparing'|'closing'|'closed';
export function createSheetMotion(driver:Driver,policy:Policy){
 let phase:Phase='hidden',generation=0;
 const transition=(kind:MotionKind,next:Phase)=>{
  const epoch=++generation;phase=next;driver.stop();
  driver.animate(kind,finished=>{
   if(epoch!==generation||phase!==next)return;
   if(!policy.isTop()){phase='hidden';return;}
   if(kind==='close'&&finished&&policy.dismissible()){
    phase='closed';policy.close();return;
   }
   if(kind==='close'){
    transition('settle','settling');return;
   }
   if(!finished)driver.move(0);
   phase='idle';
  });
 };
 const eligible=()=>phase!=='hidden'&&phase!=='closed'&&phase!=='closing'&&phase!=='preparing'&&policy.isTop()&&policy.dismissible();
 const canDrag=()=>phase==='idle'&&eligible();
 const dismiss=()=>{
  if(!eligible())return;
  if(!policy.beforeDismiss){transition('close','closing');return;}
  // The closing intent is serialized before calling the optional save gate.
  // A declined/failed save settles the SAME layer, not a second modal.
  const wasOpening=phase==='opening';const epoch=++generation;phase='preparing';driver.stop();
  const decide=(allowed:boolean)=>{
   if(epoch!==generation||phase!=='preparing')return;
   if(!policy.isTop()){phase='hidden';return;}
   if(allowed&&policy.dismissible())transition('close','closing');
   else transition('settle','settling');
  };
  try{const result=policy.beforeDismiss();if(typeof result==='boolean')decide(result);else{if(wasOpening)driver.move(0);void result.then(decide,()=>decide(false));}}
  catch{decide(false);}
 };
 return {
  activate:()=>transition('open','opening'),
  deactivate:()=>{generation++;phase='hidden';driver.stop();},
  canDrag,
  begin:()=>{if(canDrag()){generation++;phase='dragging';driver.stop();}},
  move:(dy:number)=>{if(phase==='dragging'&&policy.isTop()&&policy.dismissible())driver.move(Math.max(0,dy));},
  release:(dy:number,vy:number)=>{
   if(phase!=='dragging'||!policy.isTop())return;
   if(policy.dismissible()&&sheetShouldDismiss(dy,vy))dismiss();
   else transition('settle','settling');
  },
  cancel:()=>{if(phase==='dragging'&&policy.isTop())transition('settle','settling');},
  dismiss,
 };
}
