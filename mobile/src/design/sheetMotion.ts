/** Animation lifecycle shared by all modal sheets. One driver per Animated.Value;
 * callbacks from an interrupted/hidden/unmounted sheet cannot dismiss another layer. */
export const SHEET_NATIVE_DRIVER=true;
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
   if(policy.dismissible()&&(dy>80||dy>25&&vy>.9))dismiss();
   else transition('settle','settling');
  },
  cancel:()=>{if(phase==='dragging'&&policy.isTop())transition('settle','settling');},
  dismiss,
 };
}
