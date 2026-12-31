/** A single RPC, with explicit deadline and bounded JSON. No automatic retries:
 * consent mutations may have succeeded even when their response was lost. */
export const BANK_RPC_TIMEOUT_MS=70000;
export const BANK_RPC_MAX_BYTES=24*1024*1024;
type Fetcher=(url:string,init:RequestInit)=>Promise<Response>;
const byteLength=(value:string)=>{
 let bytes=0;
 for(const c of value){const n=c.codePointAt(0)!;bytes+=n<0x80?1:n<0x800?2:n<0x10000?3:4;}
 return bytes;
};
async function boundedResponse(response:Response,limit:number){
 if(Number(response.headers.get('content-length'))>limit)throw Error('VOLUME');
 if(response.status===401)return {};
 let text='';
 if(response.body?.getReader&&typeof TextDecoder==='function'){
  const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let size=0;
  try{
   for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();throw Error('VOLUME');}text+=decoder.decode(value,{stream:true});}
   text+=decoder.decode();
  }finally{reader.releaseLock();}
 }else{
  // React Native may expose only the buffered response. The private Worker
  // also bounds its payload; still reject known or actual oversized bodies.
  text=await response.text();
  if(text.length>limit||byteLength(text)>limit)throw Error('VOLUME');
 }
 try{return JSON.parse(text);}catch{if(!response.ok)return {};throw Error('INVALID_REPLY');}
}
export async function bankFetch(url:string,init:RequestInit,timeoutMs=BANK_RPC_TIMEOUT_MS,limit=BANK_RPC_MAX_BYTES,transport:Fetcher=fetch){
 const controller=new AbortController();
 let timer:ReturnType<typeof setTimeout>|undefined,expired=false;
 const deadline=new Promise<never>((_,reject)=>{
  timer=setTimeout(()=>{expired=true;controller.abort();reject(Error('TIMEOUT'));},Math.max(1,Math.min(BANK_RPC_TIMEOUT_MS,timeoutMs)));
 });
 try{
  return await Promise.race([
   (async()=>{const response=await transport(url,{...init,signal:controller.signal});return {ok:response.ok,status:response.status,data:await boundedResponse(response,limit)};})(),
   deadline,
  ]);
 }catch(e){controller.abort();if(expired)throw Error('TIMEOUT');const message=e instanceof Error?e.message:'';throw Error(['VOLUME','INVALID_REPLY'].includes(message)?message:'NETWORK');}
 finally{if(timer!==undefined)clearTimeout(timer);}
}
