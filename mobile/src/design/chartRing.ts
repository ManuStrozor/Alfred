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

/** Hit test the entire angular band, including visual spacing. No overlap
 * or full dashed-circle hit target; actual arc allocation wins. */
export function ringHit(segments:ReturnType<typeof ringSegments>,x:number,y:number,size:number){
 if(size<=0||!Number.isFinite(size))return null;
 const dx=(x-size/2)*200/size,dy=(y-size/2)*200/size,r=Math.hypot(dx,dy);
 if(r<65)return 'centre';
 if(r>104)return null;
 const angle=(Math.atan2(dy,dx)+Math.PI/2+2*Math.PI)%(2*Math.PI);
 const at=angle/(2*Math.PI)*(segments[0]?.circumference??0);
 return segments.find(s=>at>=s.start&&at<s.start+s.span)?.id??null;
}
