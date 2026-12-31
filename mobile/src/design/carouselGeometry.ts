export function carouselIndex(ids:readonly string[],preferred?:string|null){return Math.max(0,ids.indexOf(preferred??''));}
export function pageIndex(offset:number,width:number,length:number){return width>0&&Number.isFinite(offset)&&length>0?Math.max(0,Math.min(length-1,Math.round(offset/width))):0;}

/** While either page can be visible, keep enough vertical space for the
 * tallest measured page. Never use a fractional/interpolated shorter height. */
export function carouselHeight(ids:readonly string[],heights:Readonly<Record<string,number>>,active:string|undefined,moving:boolean){
 const values=ids.map(id=>heights[id]).filter((h):h is number=>typeof h==='number'&&Number.isFinite(h)&&h>0);
 if(!values.length)return undefined;
 return moving||!active||!heights[active]?Math.max(...values):heights[active];
}
export function alignedPage(offset:number,width:number,length:number,tolerance=1){
 const page=pageIndex(offset,width,length);
 return width>0&&length>0&&Math.abs(offset-page*width)<=tolerance?page:null;
}

// Fixed pagination: each dot is seven dp, with a six-dp gap.
export const PAGINATION_DOT=7;
export const PAGINATION_STEP=13;
export function paginationWidth(length:number){return length>1?PAGINATION_DOT+(length-1)*PAGINATION_STEP:0;}
export function paginationRange(width:number,length:number){
 return width>0&&length>1?{inputRange:[0,width*(length-1)],outputRange:[0,PAGINATION_STEP*(length-1)]}:null;
}
export function paginationPosition(offset:number,width:number,length:number){
 const range=paginationRange(width,length);
 return range&&Number.isFinite(offset)?Math.max(0,Math.min(range.outputRange[1]!,offset/width*PAGINATION_STEP)):0;
}

/** Keep the active page and its neighbours ready before a transition. Pages
 * are retained after first visit so local drafts/filters survive pagination.
 * Returning the same set when nothing changed prevents a render per frame. */
export function carouselPages(ids:readonly string[],previous:ReadonlySet<string>,index:number):ReadonlySet<string>{
 const i=Number.isFinite(index)?Math.max(0,Math.min(ids.length-1,Math.round(index))):0;
 const from=Math.max(0,i-1),to=Math.min(ids.length-1,i+1);
 let unchanged=true;for(const id of previous)if(!ids.includes(id)){unchanged=false;break;}
 if(unchanged)for(let j=from;j<=to;j++)if(ids[j]&&!previous.has(ids[j]!)){unchanged=false;break;}
 if(unchanged)return previous;
 const next=new Set([...previous].filter(id=>ids.includes(id)));
 for(let j=from;j<=to;j++)if(ids[j])next.add(ids[j]!);
 return next;
}
