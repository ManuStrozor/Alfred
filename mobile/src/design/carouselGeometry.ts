export function carouselIndex(ids:readonly string[],preferred?:string|null){return Math.max(0,ids.indexOf(preferred??''));}
export function pageIndex(offset:number,width:number,length:number){return width>0&&Number.isFinite(offset)&&length>0?Math.max(0,Math.min(length-1,Math.round(offset/width))):0;}
