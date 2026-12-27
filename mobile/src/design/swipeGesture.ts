/** A horizontal gesture must dominate vertical scrolling; small diagonals never capture. */
export const SWIPE_WIDTH=100;
export function shouldSwipe(dx:number,dy:number){return Math.abs(dx)>12&&Math.abs(dx)>1.08*Math.abs(dy);}
export function swipeOffset(open:boolean,dx:number){return Math.max(-SWIPE_WIDTH,Math.min(0,(open?-SWIPE_WIDTH:0)+dx));}
export function swipeShouldOpen(open:boolean,dx:number,vx:number){const offset=swipeOffset(open,dx);return vx<-.5&&dx< -12||!(vx>.5&&dx>12)&&offset<-SWIPE_WIDTH/2;}
