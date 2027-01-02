/** Native process-wide guard for SDK54 ReactContext replacement. The ordinary
 * JS lane still serializes operations in one runtime, and non-Android tests
 * use it unchanged. No lease is ever force-released on a Worker timeout. */
export type LocalExecutionLease={acquireLocalLease:()=>Promise<string>;releaseLocalLease:(token:string)=>Promise<boolean>};
let lease:LocalExecutionLease|undefined;
export function configureLocalExecutionLease(transport:LocalExecutionLease){lease=transport;}
export async function withLocalExecutionLease<T>(operation:()=>Promise<T>):Promise<T>{
 const native=lease;
 if(!native)return operation();
 const token=await native.acquireLocalLease();
 if(typeof token!=='string'||!token)throw Error('Stockage local occupé.');
 try{return await operation();}
 finally{if(await native.releaseLocalLease(token)!==true)throw Error('Stockage local indisponible. Relance Alfred.');}
}
