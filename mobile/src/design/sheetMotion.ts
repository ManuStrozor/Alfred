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
type Policy={isTop:()=>boolean;dismissible:()=>boolean;close:()=>void};
type Phase='hidden'|'opening'|'idle'|'dragging'|'settling'|'closing'|'closed';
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
 const eligible=()=>phase!=='hidden'&&phase!=='closed'&&phase!=='closing'&&policy.isTop()&&policy.dismissible();
 const canDrag=()=>phase==='idle'&&eligible();
 const dismiss=()=>{if(eligible())transition('close','closing');};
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
