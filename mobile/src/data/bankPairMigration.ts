import {appReturnOrigin,finalBankOrigin} from './bankReturn.ts';
type Pair={origin:string;token:string};
type Connection={institution:string;status:string;until:number;accounts:{key:string}[]};
type State={protocol:number;connections:Connection[];pending:unknown};
const unavailable=()=>Error('Nouvelle adresse bancaire non confirmée. L’appairage et le budget restent inchangés.');
// Explicit one-shot migration from the exact previous production hostname. Never
// replay consent or import operations, rotate credentials, or clear local storage.
export async function migrateBankPair<P extends Pair>(
 old:P,hasLocalReturn:boolean,knownConnections:readonly Connection[],localKeys:readonly string[],
 status:(p:P)=>Promise<unknown>,persist:(p:P)=>Promise<void>,
){
 if(old.origin!==appReturnOrigin||hasLocalReturn||!/^[-\w]{43}$/.test(old.token))throw unavailable();
 const pair={...old,origin:finalBankOrigin},state=await status(pair) as State;
 if(!state||state.protocol!==2||state.pending!==null||!Array.isArray(state.connections)||state.connections.length>12||
 !state.connections.every(b=>b&&typeof b.institution==='string'&&['active','expired'].includes(b.status)&&Number.isFinite(b.until)&&Array.isArray(b.accounts)&&b.accounts.length<=18&&b.accounts.every(a=>a&&typeof a.key==='string'&&a.key.length>0)))throw unavailable();
 // When old status is available, all of its institutions and account keys must
 // survive. When it cannot be loaded after rename, require a known local key
 // if the budget has imported any bank accounts; historical disconnected keys
 // need not be returned. Cloudflare namespace verification remains mandatory.
 const newKeys=new Set(state.connections.flatMap(b=>b.accounts.map(a=>a.key)));
 if(knownConnections.some(b=>!state.connections.some(n=>n.institution===b.institution&&b.accounts.every(a=>n.accounts.some(x=>x.key===a.key))))||
 (!knownConnections.length&&localKeys.length>0&&!localKeys.some(k=>newKeys.has(k))))throw unavailable();
 await persist(pair);
 return {pair,state};
}
