import test from 'node:test';
import assert from 'node:assert/strict';
import {richRead, validateMaskedAliasProposal} from './rich.js';
test('0.15.1: legacy rich snapshots cannot reveal custom categories with names disabled or account suffixes',()=>{
 const p={scope:{libelles:false},comptes:[{ref:'C1',nom:'Banque fictive · 1234',budget:null}],paie:null,historique:{},operations:[{ref:'O1',compte:'C1',categorie:'Courses'},{ref:'O2',compte:'C1',categorie:'Personne fictive'}],regles:[{ref:'R1',compte:'C1',categorie:'Personne fictive'}]};
 assert.equal(richRead('consulter_budget_importe',{},p,{}).comptes[0].nom,'Banque fictive');
 assert.equal(richRead('expliquer_donut_importe',{},p,{}).comptes[0].nom,'Banque fictive');
 assert.deepEqual(richRead('consulter_operations',{},p,{}).donnees.map(x=>x.categorie),['Courses',null]);
 assert.equal(richRead('consulter_regles',{},p,{}).donnees[0].categorie,null);
 assert.equal(richRead('consulter_regles',{}, {...p,scope:{libelles:true}},{}).donnees[0].categorie,'Personne fictive');
 assert.equal(p.regles[0].categorie,'Personne fictive');
});

test('0.16 independent MCP exposes only bounded explicit masked aliases, legacy Site unchanged',()=>{
 const values=['Courses','Catégorie personnalisée 1','Catégorie personnalisée 512','Catégorie personnalisée 513','Catégorie personnalisée 01','Catégorie personnalisée secret','Nom privé'];
 const p={scope:{libelles:false},comptes:[{ref:'C1'}],operations:values.map((categorie,i)=>({ref:'O'+(i+1),compte:'C1',categorie})),regles:[{ref:'R1',compte:'C1',categorie:'Catégorie personnalisée 3'}]};
 const valuesOf=(opts)=>richRead('consulter_operations',{},p,{},opts).donnees.map(x=>x.categorie);
 assert.deepEqual(valuesOf(),['Courses',null,null,null,null,null,null]);
 assert.deepEqual(valuesOf({maskedAliases:true}),['Courses','Catégorie personnalisée 1','Catégorie personnalisée 512',null,null,null,null]);
 assert.doesNotThrow(()=>validateMaskedAliasProposal({category:'Catégorie personnalisée 1'},p));
 assert.doesNotThrow(()=>validateMaskedAliasProposal({category:'Catégorie personnalisée 3'},p));
 for(const category of ['Catégorie personnalisée 513','Catégorie personnalisée 01','Catégorie personnalisée 2','Catégorie personnalisée secret'])assert.throws(()=>validateMaskedAliasProposal({category},p));
});
