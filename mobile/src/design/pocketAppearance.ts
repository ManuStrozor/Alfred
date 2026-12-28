import type {Pocket} from '../domain/types.ts';
export const pocketPalette=['#818cf8','#22d3ee','#34d399','#fbbf24','#fb7185','#c084fc','#60a5fa','#fb923c','#a3e635','#94a3b8','#f472b6','#2dd4bf','#146047','#f87171','#dc2626','#be185d','#7c3aed','#4338ca','#2563eb','#0369a1','#0e7490','#0f766e','#15803d','#65a30d','#ca8a04','#d97706','#c2410c','#92400e','#78716c','#475569','#334155','#d8b4fe','#f9a8d4','#bae6fd','#bbf7d0'] as const;
export const symbols={
 wallet:'Pochette',cart:'Courses',home:'Logement',car:'Voiture',wifi:'Internet',phone:'Téléphone',bolt:'Électricité',water:'Eau',heart:'Santé',shield:'Assurance',gift:'Cadeaux',plane:'Voyage',coffee:'Café',food:'Restaurant',book:'Livres',school:'Études',game:'Jeux',music:'Musique',film:'Cinéma',shirt:'Vêtements',bag:'Shopping',tools:'Travaux',pet:'Animaux',train:'Transport',fuel:'Carburant',pig:'Épargne',bank:'Banque',calendar:'Échéance',sport:'Sport',baby:'Enfants',star:'Autre',globe:'Abonnements',sun:'Vacances',clock:'Temps',laptop:'Informatique',bus:'Bus',bike:'Vélo',flower:'Jardin',key:'Loyer',briefcase:'Travail', pill:'Médicaments', stethoscope:'Médecin', hospital:'Hôpital', tooth:'Dentiste', glasses:'Optique', scissors:'Coiffeur', washing:'Lessive', bed:'Hôtel', sofa:'Meubles', lightbulb:'Ampoule', plug:'Énergie', thermometer:'Chauffage', umbrella:'Protection', cloud:'Cloud', camera:'Photo', headphones:'Audio', tv:'Télévision', monitor:'Écrans', ticket:'Spectacle', map:'Sorties', mountain:'Randonnée', boat:'Bateau', parking:'Parking', road:'Péage', wrench:'Réparations', bread:'Boulangerie', apple:'Fruits', cake:'Pâtisserie', pizza:'Pizza', cup:'Boissons', box:'Colis', recycle:'Recyclage', coins:'Monnaie', card:'Carte', receipt:'Factures', tax:'Impôts', charity:'Dons', church:'Église', lock:'Sécurité', tag:'Achats', brush:'Beauté', umbrellaBeach:'Plage', moon:'Nuit', headphonesMic:'Services', watch:'Montre',
} as const;
export type PocketSymbol=keyof typeof symbols;
export const validSymbol=(value:unknown):value is PocketSymbol=> typeof value==='string'&&Object.hasOwn(symbols,value);
export const validColor=(value:unknown):value is string=>typeof value==='string'&&/^#[a-fA-F0-9]{6}$/.test(value);
export function pocketSymbol(p:Pick<Pocket,'name'|'icon'>):PocketSymbol{
 if(validSymbol(p.icon))return p.icon;
 const n=p.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const matches:[RegExp,PocketSymbol][]=[[/courses|aliment|supermarche/,'cart'],[/loyer|logement|maison|hypotheque/,'home'],[/voiture|auto|garage/,'car'],[/internet|freebox|fibre|box/,'wifi'],[/telephone|mobile/,'phone'],[/electric|edf|energie/,'bolt'],[/eau/,'water'],[/sante|mutuelle/,'heart'],[/assurance/,'shield'],[/voyage|vacances/,'plane'],[/epargne|objectif/,'pig'],[/cadeau/,'gift'],[/carburant|essence/,'fuel'],[/restaurant/,'food'],[/cine|netflix/,'film']];
 return matches.find(([re])=>re.test(n))?.[1]??'wallet';
}
export const pocketColor=(p:Pick<Pocket,'color'>)=>validColor(p.color)?p.color:pocketPalette[0];
export function progressRatio(n:number,total:number):number{return total>0?Math.max(0,Math.min(1,n/total)):n>0?1:0;}

/** Stable icon keys and stored colors unchanged; a single thematic gallery. */
const iconGroups:readonly {name:string;icons:readonly PocketSymbol[]}[]=[
 {name:'Logement',icons:['home','key','bolt','water','shield','wifi','plug','thermometer','lightbulb','tools','wrench','sofa','bed','flower','lock']},
 {name:'Vie quotidienne',icons:['cart','food','bread','apple','cake','pizza','cup','coffee','shirt','bag','tag','scissors','washing','brush','box','recycle','pet']},
 {name:'Transport',icons:['car','fuel','train','bus','bike','parking','road','boat']},
 {name:'Santé',icons:['heart','pill','stethoscope','hospital','tooth','glasses','umbrella']},
 {name:'Loisirs',icons:['plane','sun','umbrellaBeach','game','music','film','book','sport','ticket','map','mountain','camera','headphones','tv','cloud','globe','monitor','laptop','phone','headphonesMic','moon','watch']},
 {name:'Famille',icons:['baby','school','gift']},
 {name:'Finances',icons:['pig','bank','coins','card','receipt','tax','wallet']},
 {name:'Revenus et travail',icons:['briefcase','calendar','clock']},
 {name:'Autres',icons:['charity','church','star']},
];
const normalizeIcon=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
export function groupedPocketIcons(query=''){
 const included=new Set(iconGroups.flatMap(g=>g.icons));const remainder=(Object.keys(symbols) as PocketSymbol[]).filter(k=>!included.has(k));
 const groups=[...iconGroups,{name:'Autres icônes',icons:remainder}];const q=normalizeIcon(query);
 return groups.map(g=>({...g,icons:g.icons.filter(key=>!q||normalizeIcon(symbols[key]).includes(q)||normalizeIcon(g.name).includes(q))})).filter(g=>g.icons.length>0);
}
