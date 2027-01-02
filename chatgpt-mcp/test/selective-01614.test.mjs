import test from 'node:test';
import assert from 'node:assert/strict';
import {SHARED_FAMILIES,validateRich,richRead,validateProposal,validateBatchProposal} from '../relay/contracts/worker/rich.js';
import {parisDay,validateSnapshot,decryptEnvelope} from '../relay/contracts/worker/index.js';
const DAY='2027-01-01',CUT='2026-12-03',GEN=DAY+'T10:00:00.000Z';
const validate=p=>validateRich(p,{parisDay,validateSnapshot});
const budget=()=>({schema_version:1,devise:'EUR',genere_le:GEN,jour_budget:DAY,cycle:{debut:DAY,fin_exclue:'2027-02-01',mois:'2027-01',estime:false},disponible_centimes:31000,reserves_centimes:2000,depensees_centimes:1000,total_donut_centimes:34000,jours_restants:31,marge_journaliere_centimes:1000,rythme_unite:'day',rythme:'Équilibré',confort:'Nuageux',repartition:[{regle:'Besoins',centimes:3000,reserves_centimes:2000,depensees_centimes:1000},...['Envies','Épargne','Dette'].map(regle=>({regle,centimes:0,reserves_centimes:0,depensees_centimes:0})),{regle:'Reste',centimes:31000,reserves_centimes:0,depensees_centimes:0}]});
const account=(ref,b=null)=>({ref,nom:'Compte fictif '+ref,type:'checking',hors_budget:false,solde_centimes:33000,observe_le:GEN,budget:b});
const accountDetail=(ref,b=false)=>({ref,budget_initial_centimes:b?62000:null,rythme_initial_centimes:b?2000:null,duree_cycle_jours:b?31:null,origine_rythme:b?'received':null,solde_date:null,solde_origine:'registre_local',rapprochement:{du:CUT,au:DAY,manquants:1,ambigus:1,ecartes:2},operations_a_verifier:2});
const op=(ref,date,pochettes=[])=>({ref,compte:'C1',date,montant_centimes:-1000,libelle:'Commerce fictif '+ref,categorie:'Courses',regle:'Besoins',statut:'booked',paie:false,historique_seul:false,ignoree:false,pochettes});
const pocket=(ref,frequence)=>({ref,compte:'C1',nom:'Poche fictive '+ref,frequence,budget_centimes:4500,regle:frequence==='goal'?'Épargne':'Besoins',finance_centimes:4500,depense_centimes:0,reste_centimes:4500,cible_centimes:frequence==='goal'?9000:null,epargne_centimes:frequence==='goal'?4500:null});
const pd=ref=>({ref,echeances:[],echeances_tronquees:false,engagement:null,provision:null,mots_cles:[],nombre_mots_cles:0,alimentation_paie_centimes:null});
const future=()=>({compte:'C1',debut:'2027-02-01',fin_exclue:'2027-03-01',mois:'2027-02',estime:true,revenus_centimes:100000,charges_centimes:75000,contributions_objectifs_centimes:5000,disponible_centimes:25000,dates_manquantes:1});
function full(){return {schema_version:2,analyse_version:1,capabilities:['batch_classification_v1'],devise:'EUR',genere_le:GEN,jour_budget:DAY,scope:{historique:30,libelles:true,epargne:true},comptes:[account('C1',budget()),account('C2'),account('C3')],pochettes:[pocket('P1','monthly'),pocket('P2','goal')],operations:[op('O1',DAY,[{ref:'P1',centimes:1000}]),op('O2','2026-12-25',[{ref:'P2',centimes:1000}]),op('O3','2026-12-15')],deplacements:[{ref:'T1',source:'C1',destination:'C2',date:CUT,montant_centimes:100,libelle:'Transfert fictif'}],previsions:[{ref:'F1',compte:'C1',nom:'Prévision fictive',type:'expense',montant_centimes:-3000,debut:'2027-02-10',fin:'2027-02-10',intervalle_mois:1,mois_actifs:[],regle:'Besoins'}],regles:[{ref:'R1',compte:'C1',nom:'Règle fictive',pochette:'P1',categorie:'Courses',regle:'Besoins',active:true}],cycles:[{compte:'C1',debut:'2026-11-25',fin_exclue:'2026-12-25',mois:'2026-12',estime:false,revenus_centimes:100000,depenses_centimes:15000,net_centimes:85000,operations:7}],paie:{compte:'C1',mensuel_centimes:62000,jour:1},historique:{debut:CUT,total:3,transmis:3,tronque:false,deplacements_total:1,deplacements_transmis:1},enrichissement:{comptes:[accountDetail('C1',true),accountDetail('C2'),accountDetail('C3')],pochettes:[pd('P1'),pd('P2')],previsions:[{ref:'F1',jour_mois:10,indexation_bps:null,occurrences:[{date:'2027-02-10',montant_centimes:-3000,statut:'attendue'}],occurrences_tronquees:false}],regles:[{ref:'R1',critere:'label',debut:'2025-11-01',conflits:1}],cycles:[{compte:'C1',debut:'2026-11-25',fin_exclue:'2026-12-25',debut_couverture:CUT,partiel:true,categories:[{categorie:'Courses',centimes:15000}],regles:[{regle:'Besoins',centimes:15000}]}],previsionnel:[{...future(),debut:DAY,fin_exclue:'2027-02-01',mois:'2027-01',estime:false,revenus_centimes:null,charges_centimes:null,contributions_objectifs_centimes:null,disponible_centimes:31000},future()],historique:{premiere_date:CUT,derniere_date:DAY,debut_transmis:CUT,fin_transmis:DAY},rappels:{actifs:true,autorises:true,sains:true,delai_jours:3}}};}
function pick(keys){const p=full(),e=p.enrichissement,on=key=>keys.includes(key);p.scope.familles=keys;
 if(!on('comptes')){for(const r of p.comptes)Object.assign(r,{nom:r.ref,type:null,hors_budget:null,solde_centimes:null,observe_le:null});for(const r of e.comptes)Object.assign(r,{solde_date:null,solde_origine:null});}
 if(!on('budget')){for(const r of p.comptes)r.budget=null;for(const r of e.comptes)Object.assign(r,{budget_initial_centimes:null,rythme_initial_centimes:null,duree_cycle_jours:null,origine_rythme:null});e.previsionnel=e.previsionnel.filter(r=>r.debut>DAY);}
 for(const k of ['pochettes','operations','deplacements','previsions','cycles','regles'])if(!on(k)){p[k]=[];if(Array.isArray(e[k]))e[k]=[];}
 if(!on('cycles'))for(const r of p.comptes)if(r.budget!==null)r.budget.repartition=null;
 if(!on('pochettes')){for(const r of p.operations)r.pochettes=[];for(const r of p.regles)r.pochette=null;}
 if(!on('operations')){delete p.capabilities;Object.assign(p.historique,{total:0,transmis:0,tronque:false});for(const r of e.comptes)Object.assign(r,{rapprochement:null,operations_a_verifier:null});for(const r of e.regles)r.conflits=null;}
 if(!on('deplacements'))Object.assign(p.historique,{deplacements_total:0,deplacements_transmis:0});
 const dates=[...p.operations,...p.deplacements].map(r=>r.date).sort();Object.assign(e.historique,{premiere_date:dates[0]??null,derniere_date:dates.at(-1)??null,debut_transmis:dates[0]??null,fin_transmis:dates.at(-1)??null});
 if(!on('previsionnel'))e.previsionnel=[];if(!on('paie')){p.paie=null;for(const r of p.operations)r.paie=null;}if(!on('rappels'))e.rappels=null;
 if(!on('comptes')){const refs=new Set(p.comptes.filter(a=>a.budget!==null).map(a=>a.ref));for(const rows of [p.pochettes,p.operations,p.previsions,p.regles,p.cycles,e.previsionnel])for(const r of rows)refs.add(r.compte);for(const r of p.deplacements){refs.add(r.source);refs.add(r.destination);}if(p.paie)refs.add(p.paie.compte);p.comptes=p.comptes.filter(a=>refs.has(a.ref));e.comptes=e.comptes.filter(a=>refs.has(a.ref));}
 return p;
}
const paged=['operations','deplacements','pochettes','previsions','regles','cycles'];
const read=(key,p,args={})=>richRead(paged.includes(key)?'consulter_'+key:key,args,p,{});

test('all 2048 authenticated family subsets, explicit empty, and legacy contract',()=>{
 const legacy=validate(full());assert.ok(!('partages' in read('consulter_budget_importe',legacy)));assert.ok(!('partage' in read('operations',legacy)));
 for(let mask=0;mask<2**SHARED_FAMILIES.length;mask++){
  const keys=SHARED_FAMILIES.filter((_,i)=>mask&(1<<i)),p=pick(keys),on=key=>keys.includes(key);assert.equal(validate(p),p,keys.join(','));
  const before=JSON.stringify(p),combined=read('consulter_budget_importe',p),donut=read('expliquer_donut_importe',p);
  for(const out of [combined,donut]){assert.deepEqual(out.scope.familles,keys);assert.deepEqual(out.partages,Object.fromEntries(SHARED_FAMILIES.map(k=>[k,on(k)])));assert.equal(out.partage,on('budget')&&(out!==donut||on('cycles')));for(const a of out.comptes??[]){
   assert.equal('budget'in a,on('budget'));if(a.budget!==null&&a.budget!==undefined)assert.equal('repartition'in a.budget,on('cycles'));if(!on('comptes')){assert.equal(a.nom,a.ref);for(const k of ['type','hors_budget','solde_centimes','observe_le'])assert.ok(!(k in a));}
   for(const k of ['solde_date','solde_origine'])assert.equal(k in (a.details??{}),on('comptes'));
   for(const k of ['budget_initial_centimes','rythme_initial_centimes','duree_cycle_jours','origine_rythme'])assert.equal(k in (a.details??{}),on('budget'));
   for(const k of ['rapprochement','operations_a_verifier'])assert.equal(k in (a.details??{}),on('operations'));
  }}
  for(const k of ['paie','previsionnel','rappels'])assert.equal(k in combined,on(k));
  if(!on('budget')&&on('previsionnel'))assert.ok(combined.previsionnel.every(r=>r.debut>DAY));
  if(on('operations')||on('deplacements')){assert.equal('total'in combined.historique,on('operations'));assert.equal('deplacements_total'in combined.historique,on('deplacements'));}else assert.ok(!('historique'in combined));
  for(const k of paged){const out=read(k,p);assert.deepEqual(out.scope.familles,keys);assert.equal(out.partage,on(k));if(!on(k)){assert.equal(out.total,null);assert.ok(!('donnees'in out));assert.match(out.message,/Non partagé/);}else{assert.equal(out.total,p[k].length);assert.equal(out.donnees.length,p[k].length);if(k==='operations'){if(!on('pochettes'))assert.ok(out.donnees.every(r=>!('pochettes'in r)));assert.ok(out.donnees.every(r=>('paie'in r)===on('paie')));}if(k==='regles'){if(!on('pochettes'))assert.ok(out.donnees.every(r=>!('pochette'in r)));if(!on('operations'))assert.ok(out.donnees.every(r=>!('conflits'in r.details)));}}}
  assert.equal(JSON.stringify(p),before,'reads never change authenticated data');
 }
 const none=pick([]);assert.deepEqual(none.comptes,[]);assert.deepEqual(none.enrichissement.comptes,[]);assert.equal(read('operations',none,{compte:'C1'}).partage,false);
 const reminders=pick(['rappels']);assert.deepEqual(reminders.comptes,[]);assert.equal(read('consulter_budget_importe',reminders).rappels.delai_jours,3);
 const empty=pick(['operations']);empty.operations=[];empty.comptes=[];empty.enrichissement.comptes=[];empty.historique.total=empty.historique.transmis=0;empty.enrichissement.historique={premiere_date:null,derniere_date:null,debut_transmis:null,fin_transmis:null};validate(empty);assert.deepEqual(read('operations',empty).donnees,[]);assert.equal(read('operations',empty).total,0);
});
test('strict family scope, skeleton minimization, disabled fields, integrity, proposal spoof prevention',()=>{
 const bad=(keys,fn)=>{const p=pick(keys);fn(p);assert.throws(()=>validate(p));};
 for(const familles of [['budget','comptes'],['budget','budget'],['secret'],null,{},'comptes'])bad([],p=>p.scope.familles=familles);
 bad([],p=>p.scope.extra=true);bad([],p=>delete p.analyse_version);bad([],p=>delete p.enrichissement);bad([],p=>p.scope.historique=90);bad([],p=>p.comptes.push(account('C1')));bad([],p=>p.comptes.push({ref:'C1',nom:'C1',type:null,hors_budget:null,solde_centimes:null,observe_le:null,budget:null}));
 for(const [field,value] of Object.entries({nom:'Nom réel',type:'checking',hors_budget:false,solde_centimes:0,observe_le:GEN}))bad(['operations'],p=>p.comptes[0][field]=value);
 bad(['operations'],p=>p.enrichissement.comptes[0].solde_origine='registre_local');bad(['operations'],p=>p.enrichissement.comptes[0].solde_date=DAY);bad(['operations'],p=>p.comptes[0].budget=budget());bad(['budget'],p=>p.comptes[0].budget.repartition=budget().repartition);bad(['budget','cycles'],p=>p.comptes[0].budget.repartition=null);bad(['budget'],p=>p.comptes[0].budget.total_donut_centimes++);bad(['budget'],p=>p.comptes[0].budget.marge_journaliere_centimes++);bad(['budget'],p=>p.comptes[0].budget.reste_invente=1);const legacyMissing=full();legacyMissing.comptes[0].budget.repartition=null;assert.throws(()=>validate(legacyMissing));assert.throws(()=>validateSnapshot({...budget(),repartition:null},Date.parse(GEN)));assert.match(read('expliquer_donut_importe',validate(pick(['budget']))).message,/Répartition non partagée/);
 for(const field of ['budget_initial_centimes','rythme_initial_centimes','duree_cycle_jours','origine_rythme'])bad(['operations'],p=>p.enrichissement.comptes[0][field]=0);
 for(const key of paged)bad(['comptes'],p=>p[key]=full()[key]);
 for(const key of ['pochettes','previsions','cycles','regles','previsionnel'])bad(['comptes'],p=>p.enrichissement[key]=full().enrichissement[key]);
 bad(['comptes'],p=>p.paie=full().paie);bad(['comptes'],p=>p.enrichissement.rappels=full().enrichissement.rappels);bad(['comptes'],p=>p.enrichissement.comptes[0].operations_a_verifier=0);bad(['comptes'],p=>p.enrichissement.comptes[0].rapprochement=full().enrichissement.comptes[0].rapprochement);bad(['comptes'],p=>p.historique.total=1);bad(['comptes'],p=>p.historique.deplacements_total=1);bad(['comptes'],p=>p.enrichissement.historique.premiere_date=DAY);bad(['comptes'],p=>p.capabilities=full().capabilities);
 bad(['operations'],p=>p.operations[0].pochettes=full().operations[0].pochettes);bad(['operations'],p=>p.operations[0].paie=false);bad(['operations'],p=>p.operations[0].paie=true);bad(['operations','paie'],p=>p.operations[0].paie=null);bad(['regles'],p=>p.regles[0].pochette='P1');bad(['regles'],p=>p.enrichissement.regles[0].conflits=0);bad(['previsionnel'],p=>p.enrichissement.previsionnel.unshift(full().enrichissement.previsionnel[0]));bad(['operations'],p=>p.enrichissement.comptes=[]);
 bad(['operations'],p=>p.comptes=[]);bad(['operations'],p=>{p.comptes[0].ref=p.comptes[0].nom='C2';p.enrichissement.comptes[0].ref='C2';for(const r of p.operations)r.compte='C2';});bad(['operations'],p=>p.comptes.push({...p.comptes[0],ref:'C2',nom:'C2'}));
 const p=validate(pick(['operations']));assert.throws(()=>read('operations',p,{familles:['comptes']}));assert.throws(()=>read('consulter_budget_importe',p,{scope:{familles:['comptes']}}));
});
test('proposal required data families, savings protection, and legacy identical authorization',()=>{
 const actions=[
  [['comptes','pochettes'],{action:'creer_pochette',target:'C1',name:'Fictive',cents:1000,rule:'Besoins'}],
  [['pochettes'],{action:'modifier_pochette',target:'P1',cents:1000,rule:'Besoins'}],
  [['comptes','pochettes'],{action:'creer_objectif',target:'C1',name:'Fictif',cents:1000}],
  [['pochettes'],{action:'modifier_objectif',target:'P2',cents:1000}],
  [['operations'],{action:'classer_operation',target:'O1',rule:'Besoins',category:'Courses'}],
  [['operations','regles'],{action:'creer_regle',target:'O1',rule:'Besoins',category:'Courses'}],
  [['comptes','previsions'],{action:'creer_prevision',target:'C1',name:'Fictive',cents:1000,kind:'expense',date:DAY,rule:'Besoins'}],
  [['previsions'],{action:'modifier_prevision',target:'F1',name:'Fictive',cents:1000,kind:'expense',date:DAY,rule:'Besoins'}]
 ];
 for(const [needed,fields] of actions){const proposal={...fields,publication:GEN};assert.equal(validateProposal(proposal,validate(full())),proposal);assert.equal(validateProposal(proposal,validate(pick(SHARED_FAMILIES.filter(k=>needed.includes(k))))),proposal);for(const missing of needed)assert.throws(()=>validateProposal(proposal,validate(pick(SHARED_FAMILIES.filter(k=>needed.includes(k)&&k!==missing)))),/non partagée/);}
 const batch={publication:GEN,items:[{action:'classer_operation',target:'O1',rule:'Besoins',category:'Courses'},{action:'classer_operation',target:'O2',rule:'Envies',category:'Courses'}]};
 assert.throws(()=>validateBatchProposal(batch,validate(pick(['pochettes','operations']))),/épargne protégée/);
 assert.equal(validateBatchProposal(batch,validate(pick(['operations']))),batch);const paid=pick(['operations','paie']);paid.operations[0].paie=true;validate(paid);assert.throws(()=>validateProposal({...batch.items[0],publication:GEN},paid),/Opération non admissible/); // hidden pocket links stay hidden; device still checks local protected goal
 assert.throws(()=>validateBatchProposal(batch,validate(pick(['pochettes']))));
});
test('selective encrypted envelope is accepted, authenticated scope cannot be edited or spoofed',async()=>{
 const key=crypto.getRandomValues(new Uint8Array(32)),pair='P'.repeat(22),generated=Date.parse(GEN),row={pair_id:pair,aead_key:Buffer.from(key).toString('base64url'),watermark_ms:generated};
 const p=pick(['operations']),iv=crypto.getRandomValues(new Uint8Array(12)),aes=await crypto.subtle.importKey('raw',key,'AES-GCM',false,['encrypt']);
 const make=async payload=>({v:2,pair,generated,day:DAY,nonce:Buffer.from(iv).toString('base64url'),ciphertext:Buffer.from(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode('ALFRED2|'+pair+'|'+generated+'|'+DAY)},aes,new TextEncoder().encode(JSON.stringify(payload)))).toString('base64url')});
 const envelope=await make(p);assert.deepEqual(await decryptEnvelope(row,envelope,generated),p);
 const forged=structuredClone(p);forged.scope.familles=[];await assert.rejects(decryptEnvelope(row,await make(forged),generated));
});
