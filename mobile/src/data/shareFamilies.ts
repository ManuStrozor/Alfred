/** Canonical consent order shared by Android, native persistence and MCP.
 * Missing list means the exact legacy format; an explicit empty list shares
 * no family. Do not silently normalize invalid scope or broaden an old grant. */
export const SHARE_FAMILIES=['comptes','budget','pochettes','operations','deplacements','previsions','previsionnel','cycles','regles','paie','rappels'] as const;
export type ShareFamily=typeof SHARE_FAMILIES[number];
export type FamilyScope={historique:0|30|90|365;libelles:boolean;epargne:boolean;familles?:ShareFamily[]};
export const SHARE_FAMILY_LABELS:Record<ShareFamily,string>={comptes:'Comptes et soldes',budget:'Budget et rythme',pochettes:'Pochettes et échéances',operations:'Opérations',deplacements:'Déplacements internes',previsions:'Dépenses et revenus prévus',previsionnel:'Prévisionnel',cycles:'Cycles et répartition',regles:'Règles automatiques',paie:'Salaire',rappels:'Rappels'};
export function validRichScope(value:unknown):value is FamilyScope{
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const s=value as FamilyScope,keys=Object.keys(s);
 if(![0,30,90,365].includes(s.historique)||typeof s.libelles!=='boolean'||typeof s.epargne!=='boolean'||!['historique','libelles','epargne'].every(k=>Object.hasOwn(s,k)))return false;
 if(!Object.hasOwn(s,'familles'))return keys.length===3;
 if(keys.length!==4||!Array.isArray(s.familles)||s.familles.length>SHARE_FAMILIES.length)return false;
 let last=-1;for(const f of s.familles){const i=SHARE_FAMILIES.indexOf(f);if(i<=last)return false;last=i;}
 return true;
}
export function familyEnabled(scope:FamilyScope,family:ShareFamily){return scope.familles===undefined||scope.familles.includes(family);}
export function setShareFamily(scope:FamilyScope,family:ShareFamily,enabled:boolean):FamilyScope{
 if(!validRichScope(scope)||!SHARE_FAMILIES.includes(family))throw Error('Paramètres du partage invalides.');
 const list=SHARE_FAMILIES.filter(f=>f===family?enabled:familyEnabled(scope,f));
 return {historique:scope.historique,libelles:scope.libelles,epargne:scope.epargne,familles:list};
}

/** Manual publication explicitly names all enabled families, even if the old
 * persisted grant was the historical implicit-full scope. Never call this
 * during automatic publication or passive migration. */
export function explicitShareScope(scope:FamilyScope):FamilyScope{
 if(!validRichScope(scope))throw Error('Paramètres du partage invalides.');
 return scope.familles===undefined?{...scope,familles:[...SHARE_FAMILIES]}:scope;
}
