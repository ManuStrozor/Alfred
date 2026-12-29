/** Only brand logo URLs already supplied by Enable Banking; no guessing from
 * account names, no identifiers or balances in cache. */
export type BankBrands=Record<string,string>;
export function logoURL(v?:unknown){
 if(typeof v!=='string'||v.length>300)return null;
 try{const u=new URL(v);return u.protocol==='https:'&&u.hostname==='enablebanking.com'&&!u.port&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/brands\/FR\/[^/]+\/$/.test(u.pathname)&&!/%(?:2f|5c|00|0a|0d)/i.test(u.pathname)?u.href:null;}catch{return null;}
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
