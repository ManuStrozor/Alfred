/** Extra scrollable space only for the portion of the viewport covered by IME.
 * Already resized windows produce zero; do not add full keyboard height again. */
export function imeOverlap(y:number,height:number,keyboardY:number){
 if(![y,height,keyboardY].every(Number.isFinite)||height<=0)return 0;
 return Math.max(0,Math.min(height,y+height-keyboardY));
}
