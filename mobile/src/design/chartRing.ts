/** Segment geometry is visual only: each arc stays within its exact allocated length. */
export function ringSegments(slices:readonly {id:string;amount:number;color:string}[],total:number,radius=82,stroke=11,gap=5){
 const circumference=2*Math.PI*radius;let cursor=0;
 if(total<=0||!Number.isFinite(total))return [];
 const positive=slices.filter(x=>x.amount>0&&Number.isFinite(x.amount));
 return positive.map(x=>{
  const span=Math.min(Math.max(0,circumference-cursor),x.amount/total*circumference),start=cursor;cursor+=span;
  const full=positive.length===1&&span>=circumference-1e-6;
  // Account for round end caps; shrink micro-arcs rather than overlapping adjacent categories.
  const width=full?stroke:Math.min(stroke,span*.48),space=full?0:Math.min(gap,span*.2);
  const length=full?circumference:Math.max(0,span-space-width),offset=-(start+(space+width)/2);
  return {...x,span,start,length,offset,width,circumference,full};
 }).filter(x=>x.span>0&&x.width>0&&x.length>0);
}
