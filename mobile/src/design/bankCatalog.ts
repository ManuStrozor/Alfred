/** The provider catalog is not paginated or capped by the Android picker.
 * Names remain exact provider identifiers; only the search is case-insensitive. */
export function availableCatalogBanks<T extends {name:string}>(banks:readonly T[],connections:readonly {institution:string}[],query:string):T[]{
 const connected=new Set(connections.map(c=>c.institution)),search=query.trim().toLocaleLowerCase('fr-FR');
 return banks.filter(bank=>!connected.has(bank.name)&&bank.name.toLocaleLowerCase('fr-FR').includes(search));
}

export const BANK_GRID_GAP=8;
// FlatList counts rows when numColumns > 1. Never cap or slice the data itself.
export const BANK_GRID_INITIAL_ROWS=4;
export const BANK_GRID_BATCH_ROWS=2;
export const BANK_GRID_WINDOW=3;
/** Four columns on an ordinary portrait phone. Allow larger touch targets and
 * readable fallback names on narrow screens or with enlarged system text. */
export function bankGridLayout(width:number,fontScale:number){
 const available=Math.max(1,Number.isFinite(width)?Math.floor(width):1),scale=Math.max(1,Number.isFinite(fontScale)?fontScale:1);
 const columns=Math.max(1,Math.min(4,Math.floor((available+BANK_GRID_GAP)/(72*scale+BANK_GRID_GAP))));
 const tileWidth=Math.floor((available-(columns-1)*BANK_GRID_GAP)/columns);
 const logoSize=Math.max(1,Math.min(96,tileWidth-16));
 return {columns,tileWidth,logoSize,tileHeight:Math.max(48,Math.min(112,tileWidth))};
}
