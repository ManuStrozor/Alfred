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

/** Wider annulus, exact angular allocation on the painted ring. The invisible
 * inner/outer skirt gives narrow parts an additional target; nearest centre
 * wins deterministically, never replacing a neighbouring painted arc. */
export function ringHit(segments:ReturnType<typeof ringSegments>,x:number,y:number,size:number){
 if(size<=0||!Number.isFinite(size))return null;
 const dx=(x-size/2)*200/size,dy=(y-size/2)*200/size,r=Math.hypot(dx,dy);
 if(r<54)return 'centre';
 if(r>104||!segments.length)return null;
 const angle=(Math.atan2(dy,dx)+Math.PI/2+2*Math.PI)%(2*Math.PI);
 const circumference=segments[0]!.circumference, radius=circumference/(2*Math.PI),at=angle/(2*Math.PI)*circumference;
 const exact=segments.find(s=>at>=s.start&&at<s.start+s.span);
 // Preserve ownership on the visible annulus. Away from the painted arc,
 // tiny targets borrow only invisible space, including across angle zero.
 if(Math.abs(r-radius)>12){
  const tolerance=22*200/size*radius/Math.max(r,1);
  const nearest=segments.filter(s=>s.span<circumference*.035).map(s=>{
   const d=Math.abs(at-(s.start+s.span/2));
   return {id:s.id,d:Math.min(d,circumference-d)};
  }).filter(s=>s.d<=tolerance).sort((a,b)=>a.d-b.d||a.id.localeCompare(b.id))[0];
  if(nearest)return nearest.id;
 }
 return exact?.id??null;
}
