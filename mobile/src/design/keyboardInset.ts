/** Extra scrollable space only for the portion of the viewport covered by IME.
 * Already resized windows produce zero; do not add full keyboard height again. */
export function imeOverlap(y:number,height:number,keyboardY:number){
 if(![y,height,keyboardY].every(Number.isFinite)||height<=0)return 0;
 return Math.max(0,Math.min(height,y+height-keyboardY));
}

/** A delayed native measurement is valid only for the current reveal request.
 * Closing the IME or disposing the scroll invalidates all pending callbacks. */
export function createRevealEpoch(){
 let epoch=0;
 return {next:()=>++epoch,current:(value:number)=>value===epoch,cancel:()=>{epoch++;}};
}

/** Root viewport measured in screen coordinates. Native resize may already
 * have removed the IME area; only the intersection is compensated. */
export type ImeViewport={screenY:number;height:number;overlap:number;visible:boolean;authoritative?:boolean};
export function sheetViewport(rootHeight:number,screenY:number,native:ImeViewport|null,keyboardY:number|null,topInset:number){
 const height=Math.max(0,Number.isFinite(rootHeight)&&rootHeight>0?rootHeight:native?.height??0);
 const fallback=keyboardY!=null&&Number.isFinite(keyboardY)?imeOverlap(native?.screenY??screenY,height,keyboardY):0;
 // Modern Android root insets are authoritative even if RN misses didHide.
 const visible=native?.authoritative?native.visible:!!native?.visible||keyboardY!=null;
 // Native frames and Yoga layout may arrive in different orders while resizing.
 // Recover keyboard top from the measured frame, then intersect the CURRENT root.
 const measured=native?.visible?imeOverlap(native.screenY,height,native.screenY+native.height-native.overlap):fallback;
 const overlap=visible?Math.max(0,Math.min(height,measured)):0;
 const available=Math.max(0,height-overlap);
 // The whole panel (title, handle, body and buttons) stays within the
 // unobscured region. Use the extra height when a keyboard is shown.
 const maxHeight=Math.max(0,visible?available-Math.max(0,topInset)-6:available*.88);
 return {height,visible,overlap,available,maxHeight};
}
/** Both measurements use the same coordinate system. Never add keyboard
 * height to the scroll offset when the viewport already shrank. */
export function revealScrollOffset(current:number,viewportY:number,viewportHeight:number,inputY:number,inputHeight:number,extraOverlap=0,gap=12){
 if(![current,viewportY,viewportHeight,inputY,inputHeight,extraOverlap,gap].every(Number.isFinite)||viewportHeight<=0||inputHeight<=0)return Math.max(0,current||0);
 const bottom=viewportY+Math.max(0,viewportHeight-extraOverlap)-gap,top=viewportY+gap;
 const delta=inputY<top?inputY-top:inputY+inputHeight>bottom?inputY+inputHeight-bottom:0;
 return Math.max(0,current+delta);
}
