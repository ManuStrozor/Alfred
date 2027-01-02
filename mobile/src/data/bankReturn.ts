export const appReturnOrigin='https://alfred.manustrozor.workers.dev';
export const finalBankOrigin='https://alfred-bank.manustrozor.workers.dev';
export const supportsBankReturn=(origin:string)=>origin===appReturnOrigin||origin===finalBankOrigin;
export const isBankReturn=(url:string|null)=>url===appReturnOrigin+'/app/return'||url===finalBankOrigin+'/app/return'||url==='alfred-prive://bank-return';
export type BankReturn={origin:string;institution:string;returnId:string};
export type ReturnState={pending?:{institution:string;ready:boolean;returnId?:string}|null;connections?:{institution:string;status:string}[]};
export function validBankReturn(v:unknown,origin:string):v is BankReturn {
 const a=v as BankReturn|null;
 return !!a&&supportsBankReturn(origin)&&a.origin===origin&&typeof a.institution==='string'&&a.institution.length>0&&typeof a.returnId==='string'&&/^[-\w]{43}$/.test(a.returnId);
}
// The URL is only a wake-up signal. The paired API and private local marker
// determine which authorization can be completed.
export async function completeBankReturn<T extends ReturnState>(marker:BankReturn,status:()=>Promise<T>,finish:(args:{institution:string;returnId:string})=>Promise<T>){
 const current=await status(),p=current.pending;
 if(!p||p.institution!==marker.institution||p.returnId!==marker.returnId)return {state:current,done:true,connected:!!current.connections?.some(b=>b.institution===marker.institution&&b.status==='active')};
 if(!p.ready)return {state:current,done:false,connected:false};
 const result=await finish({institution:marker.institution,returnId:marker.returnId});
 const done=!result.pending||result.pending.returnId!==marker.returnId;
 return {state:result,done,connected:done&&!!result.connections?.some(b=>b.institution===marker.institution&&b.status==='active')};
}
