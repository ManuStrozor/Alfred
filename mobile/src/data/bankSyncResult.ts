export type BankRefreshStatus='success'|'warning'|'error'|'info';
export type BankRefreshResult={status:BankRefreshStatus;message:string;error?:string};
export type BankRefreshSummary={count:number;history:number;n:number;pendingCount:number;warnings:string[];failures:string[];skipped:string[]};
export function bankRefreshResult(s:BankRefreshSummary):BankRefreshResult{
 const {count,history,n,pendingCount,warnings,failures,skipped}=s;
 const completed=count+history>0;
 const status:BankRefreshStatus=completed?(warnings.length||failures.length?'warning':'success'):failures.length?'error':warnings.length?'warning':'info';
 const header=completed?count+' compte(s) actualisé(s) · '+n+' nouvelle(s) opération(s).'+(pendingCount?' '+pendingCount+' en attente.':''):failures.length?'Synchronisation non aboutie.':skipped.length?'Synchronisation récente.':'Aucun compte bancaire à synchroniser.';
 return {status,message:[header,...failures,...warnings,...skipped].join('\n'),...(failures.length?{error:failures.join('\n')}:{})};
}
export function bankRefreshTitle(status:BankRefreshStatus){return status==='warning'?'Synchronisation avec avertissement':status==='error'?'Échec de synchronisation':status==='success'?'Synchronisation réussie':'Synchronisation bancaire';}
