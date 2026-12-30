/** The artwork owns the OUTER card, not the padded carousel viewport. */
export const ATMOSPHERE_FRAME={position:'absolute',top:0,right:0,bottom:0,left:0} as const;
export const SKY_RATIO=480/380;
export function skyFrame(cardWidth:number){
 return {position:'absolute' as const,top:0,left:0,width:cardWidth,height:cardWidth/SKY_RATIO};
}
/** Stacked opaque card-sized layers: below the incoming image the outgoing
 * one stays covered, not dimmed against the card. Effective weights are
 * 1-t and t, even at halfway and when a level has no illustration. */
export function atmosphereRange(index:number,pageWidth:number){
 return index>0&&pageWidth>0?{inputRange:[(index-1)*pageWidth,index*pageWidth],outputRange:[0,1]}:null;
}
export function atmosphereOpacity(index:number,offset:number,pageWidth:number){
 const range=atmosphereRange(index,pageWidth);
 return range&&Number.isFinite(offset)?Math.max(0,Math.min(1,(offset-range.inputRange[0]!)/pageWidth)):index===0?1:0;
}
export function atmosphereWeights(length:number,offset:number,pageWidth:number,active:number,reduced:boolean,hidden:boolean){
 if(hidden)return [];
 if(reduced||pageWidth<=0)return Array.from({length},(_,i)=>i===Math.max(0,Math.min(length-1,active))?1:0);
 let uncovered=1;const output=Array<number>(length).fill(0);
 for(let i=length-1;i>=0;i--){const a=atmosphereOpacity(i,offset,pageWidth);output[i]=a*uncovered;uncovered*=1-a;}
 return output;
}
