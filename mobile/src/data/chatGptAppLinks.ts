export const CHATGPT_SITE='https://alfred.levelstrawberry4.chatgpt.site';
export const CHATGPT_CONNECT_URL=CHATGPT_SITE+'/?app=1';
export const CHATGPT_CALLBACK=CHATGPT_SITE+'/alfred/return';
export const CHATGPT_CLIENT='Alfred – connexion privée';
const MCP='https://alfred-mcp.manustrozor.workers.dev';
export type ChatGptAppLink={kind:'authorize';code:string;handle:string}|{kind:'connected'};
const authorize=/^https:\/\/alfred-mcp\.manustrozor\.workers\.dev\/app\/chatgpt\/authorize#code=([A-Za-z0-9_-]{22})&handle=([A-Za-z0-9_-]{43})$/;
export function parseChatGptAppLink(url:string|null):ChatGptAppLink|null{
 if(url===MCP+'/app/chatgpt/connected')return {kind:'connected'};
 if(!url||url.length>180)return null;
 const match=authorize.exec(url);
 return match&&match[0]===url?{kind:'authorize',code:match[1]!,handle:match[2]!}:null;
}
export function chatGptContinueUrl(link:Extract<ChatGptAppLink,{kind:'authorize'}>):string{
 if(link.code.length!==22||link.handle.length!==43||!/^[A-Za-z0-9_-]{22}$/.test(link.code)||!/^[A-Za-z0-9_-]{43}$/.test(link.handle))throw Error('Demande invalide.');
 return MCP+'/app/chatgpt/continue#code='+link.code+'&handle='+link.handle;
}
// Only in memory. An unsolicited link can never trigger native authorization,
// and a return notification is only a hint to verify authenticated owner state.
export function createChatGptAppFlow(now=()=>Date.now()){
 let phase:'idle'|'started'|'review'|'approved'='idle',expires=0,resumePair=false,returned=false;
 const valid=()=>phase!=='idle'&&now()<expires;
 const clear=()=>{phase='idle';expires=0;resumePair=false;returned=false;};
 return {
  // Foreground recovery may create a pair only when no authorization or
  // association was present at the start of this locally approved flow.
  begin(allowResumePair=false){phase='started';expires=now()+10*60_000;resumePair=allowResumePair;returned=false;},
  claim(){if(!valid()||phase!=='started')return false;phase='review';return true;},
  approve(){if(!valid()||phase!=='review'){clear();return false;}phase='approved';return true;},
  noteReturn(){if(!valid()||(phase!=='approved'&&phase!=='started'))return false;returned=true;return true;},
  pending(){return valid()&&(phase==='approved'||phase==='started'&&returned)?{phase,returned,resumePair:phase==='approved'&&resumePair}:null;},
  completed(): 'started'|'approved'|null {if(!valid()||(phase!=='approved'&&phase!=='started'))return null;const verifiedPhase=phase;clear();return verifiedPhase;},
  clear,
 };
}
export const chatGptAppFlow=createChatGptAppFlow();
