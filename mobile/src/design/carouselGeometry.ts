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
