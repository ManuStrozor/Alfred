import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseChatGptAppLink,chatGptContinueUrl,createChatGptAppFlow} from '../src/data/chatGptAppLinks.ts';
const base='https://alfred-mcp.manustrozor.workers.dev/app/chatgpt/';
const code='A'.repeat(22),handle='B'.repeat(43),auth=base+'authorize#code='+code+'&handle='+handle;
test('exact verified HTTPS Android routes only, no query, extra parameter, foreign or redirect',()=>{
 assert.deepEqual(parseChatGptAppLink(auth),{kind:'authorize',code,handle});
 assert.deepEqual(parseChatGptAppLink(base+'connected'),{kind:'connected'});
 for(const url of [auth+'&next=https://evil.example',auth+'\n',auth+'A',auth.replace('#','?'),auth.replace('https','http'),auth.replace('alfred-mcp.','x.alfred-mcp.'),auth.replace('/app/','/app//'),auth.replace('workers.dev','workers.dev:443'),base+'connected#',base+'connected?x',base+'continue#code='+code+'&handle='+handle,null])assert.equal(parseChatGptAppLink(url),null);
 assert.equal(chatGptContinueUrl({kind:'authorize',code,handle}),base+'continue#code='+code+'&handle='+handle);
 assert.throws(()=>chatGptContinueUrl({kind:'authorize',code:'https://evil.example',handle}));
 const app=JSON.parse(readFileSync(new URL('../app.json',import.meta.url),'utf8'));
 assert.deepEqual(app.expo.android.intentFilters.find((f)=>f.data[0].host==='alfred-mcp.manustrozor.workers.dev'),{action:'VIEW',autoVerify:true,data:[{scheme:'https',host:'alfred-mcp.manustrozor.workers.dev',path:'/app/chatgpt/authorize'},{scheme:'https',host:'alfred-mcp.manustrozor.workers.dev',path:'/app/chatgpt/connected'}],category:['BROWSABLE','DEFAULT']});
});
test('local flow is single-use, explicit and time-bounded',()=>{
 let time=0;const f=createChatGptAppFlow(()=>time);
 assert.equal(f.claim(),false);assert.equal(f.completed(),null);
 f.begin();assert.equal(f.claim(),true);assert.equal(f.claim(),false);assert.equal(f.completed(),null);assert.equal(f.approve(),true);assert.equal(f.completed(),'approved');assert.equal(f.completed(),null);
 f.begin();assert.equal(f.completed(),'started');assert.equal(f.completed(),null);
 f.begin();time+=600001;assert.equal(f.claim(),false);
 f.begin();assert.equal(f.claim(),true);f.clear();assert.equal(f.approve(),false);assert.equal(f.completed(),null);
});

test('foreground recovery is specific to first approved association and return hint never authorizes',()=>{
 let time=0;const f=createChatGptAppFlow(()=>time);
 f.begin(true);assert.equal(f.pending(),null);assert.equal(f.claim(),true);assert.equal(f.pending(),null);
 assert.equal(f.noteReturn(),false);assert.equal(f.approve(),true);assert.deepEqual(f.pending(),{phase:'approved',returned:false,resumePair:true});
 assert.equal(f.noteReturn(),true);assert.deepEqual(f.pending(),{phase:'approved',returned:true,resumePair:true});
 assert.equal(f.completed(),'approved');assert.equal(f.pending(),null);assert.equal(f.noteReturn(),false);
 f.begin(false);f.claim();f.approve();assert.equal(f.pending().resumePair,false);time+=600001;assert.equal(f.pending(),null);
});
