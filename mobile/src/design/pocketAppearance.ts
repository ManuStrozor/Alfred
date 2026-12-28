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
