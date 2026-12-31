import test from 'node:test';
import assert from 'node:assert/strict';
import {richRead} from './rich.js';
test('0.15.1: legacy rich snapshots cannot reveal custom categories with names disabled or account suffixes',()=>{
 const p={scope:{libelles:false},comptes:[{ref:'C1',nom:'Banque fictive · 1234',budget:null}],paie:null,historique:{},operations:[{ref:'O1',compte:'C1',categorie:'Courses'},{ref:'O2',compte:'C1',categorie:'Personne fictive'}],regles:[{ref:'R1',compte:'C1',categorie:'Personne fictive'}]};
 assert.equal(richRead('consulter_budget_importe',{},p,{}).comptes[0].nom,'Banque fictive');
 assert.equal(richRead('expliquer_donut_importe',{},p,{}).comptes[0].nom,'Banque fictive');
 assert.deepEqual(richRead('consulter_operations',{},p,{}).donnees.map(x=>x.categorie),['Courses',null]);
 assert.equal(richRead('consulter_regles',{},p,{}).donnees[0].categorie,null);
 assert.equal(richRead('consulter_regles',{}, {...p,scope:{libelles:true}},{}).donnees[0].categorie,'Personne fictive');
 assert.equal(p.regles[0].categorie,'Personne fictive');
});
