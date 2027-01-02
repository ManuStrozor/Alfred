/** Only brand logo URLs already supplied by Enable Banking, regardless of
 * the brand asset country (which may differ from the institution country); no guessing from
 * account names, no identifiers or balances in cache. */
export type BankBrands=Record<string,string>;
export function logoURL(v?:unknown){
 if(typeof v!=='string'||v.length>512)return null;
 try{const u=new URL(v);return u.protocol==='https:'&&u.hostname==='enablebanking.com'&&!u.port&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/brands\/[A-Z]{2}\/[^/]+\/$/.test(u.pathname)&&!/%(?:2f|5c|00|0a|0d)/i.test(u.pathname)?u.href:null;}catch{return null;}
}
/** Ask the provider for a bounded, aspect-preserving thumbnail, rather than
 * transferring its potentially multi-megapixel original. Buckets keep cache
 * keys stable across tiny layout changes and cover the maximum 96 dp tile on
 * a 4x density phone. The original validator remains the only trust boundary;
 * callers cannot supply a transform, origin, query or extra path segment. */
export function bankLogoThumbnail(value:unknown,sideDp:number,scale:number){
 const original=logoURL(value);if(!original)return null;
 const dp=Number.isFinite(sideDp)&&sideDp>0?sideDp:1,density=Number.isFinite(scale)&&scale>0?scale:1;
 const required=dp*density,side=[96,128,192,256,384].find(n=>n>=required)??384;
 return original+'-/preview/'+side+'x'+side+'/';
}
export function normalizeBrands(value:unknown):BankBrands{
 const brands:BankBrands=Object.create(null);if(!value||typeof value!=='object'||Array.isArray(value))return brands;
 for(const [name,v] of Object.entries(value).slice(-32)){const url=logoURL(v);if(name&&name.length<=180&&url)brands[name]=url;}
 return brands;
}
export function mergeBrands(previous:BankBrands,connections:readonly {institution:string;logo?:unknown}[],catalog:readonly {name:string;logo?:unknown}[]=[]):BankBrands{
 const brands=normalizeBrands(previous);
 for(const b of connections){const url=logoURL(b.logo)??logoURL(catalog.find(c=>c.name===b.institution)?.logo);if(typeof b.institution==='string'&&b.institution.length&&b.institution.length<=180&&url){delete brands[b.institution];brands[b.institution]=url;}}
 return normalizeBrands(brands);
}
export function institutionLogo(brands:BankBrands,institution?:string|null){return institution&&Object.hasOwn(brands,institution)?logoURL(brands[institution]):null;}
