/** A horizontal gesture must dominate vertical scrolling; small diagonals never capture. */
export const SWIPE_WIDTH=100;
export function shouldSwipe(dx:number,dy:number){return Math.abs(dx)>12&&Math.abs(dx)>1.08*Math.abs(dy);}
export function swipeOffset(open:boolean,dx:number,width=SWIPE_WIDTH){return Math.max(-width,Math.min(0,(open?-width:0)+dx));}
export function swipeShouldOpen(open:boolean,dx:number,vx:number,width=SWIPE_WIDTH){const offset=swipeOffset(open,dx,width);return vx<-.5&&dx< -12||!(vx>.5&&dx>12)&&offset<-width/2;}
