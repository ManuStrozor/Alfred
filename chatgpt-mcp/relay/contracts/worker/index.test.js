import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './index.js';
const req = (path, params) => worker.fetch(new Request('https://example.test'+path, params === undefined ? {} : {method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify(params)}));
async function tool(name,args={}) {
  const response=await req('/mcp',{jsonrpc:'2.0',id:5,method:'tools/call',params:{name,arguments:args}});
  assert.equal(response.status,200);return (await response.json()).result;
}
test('MCP discover',async()=>{const r=await req('/mcp',{jsonrpc:'2.0',id:1,method:'server/discover'});assert.deepEqual((await r.json()).result.supportedVersions,['2026-07-28']);});
test('MCP listing, canonical names and aliases describe imported data exclusively, read-only',async()=>{
  const r=await req('/mcp',{jsonrpc:'2.0',id:2,method:'tools/list'}); const t=(await r.json()).result.tools; assert.equal(t.length,12);
  assert.ok(t.filter(x=>x.name!=="proposer_modification").every(x=>x.annotations.readOnlyHint && !/fictif|démo/i.test(x.description)));assert.equal(t.find(x=>x.name==="proposer_modification").annotations.readOnlyHint,false);assert.ok(!t.some(x=>x.name.startsWith("simuler")));
  assert.deepEqual(t[0].inputSchema,t[1].inputSchema);assert.deepEqual(t[2].inputSchema,t[3].inputSchema);
});
test('MCP initialization no demo branding',async()=>{
  const r=await req('/mcp',{jsonrpc:'2.0',id:2,method:'initialize'});assert.deepEqual((await r.json()).result.serverInfo,{name:'alfred',version:'0.5.0'});
});
test('All tools deny unauthenticated callers rather than invent values',async()=>{
  for(const name of ['consulter_budget','consulter_budget_importe','expliquer_donut','expliquer_donut_importe','consulter_operations','consulter_deplacements','consulter_pochettes','consulter_previsions','consulter_regles','consulter_cycles','proposer_modification','etat_modification']){
    const r=await tool(name,name.startsWith('simuler')?{montant_eur:85}:{});
    assert.equal(r.isError,true);assert.match(r.content[0].text,/Identité/);assert.equal(r.structuredContent,undefined);
  }
});
test('Unknown tool and invalid arguments refused',async()=>{assert.equal((await tool('__proto__')).isError,true);assert.equal((await tool('consulter_budget',[])).isError,true);});
test('Fictitious web simulation removed; page contains no demo figures or branding',async()=>{
 const r=await req('/simulate',{montant_eur:85});assert.equal(r.status,404);
 const page=await req('/');const html=await page.text();assert.match(html,/<title>Alfred<\/title>/);
 assert.doesNotMatch(html,/Compte Démo|Alfred Démo|Mode Démo|40 €|240 €|155 €|2027-01-22|\/simulate|ficti/i);
});
