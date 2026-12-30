/** Expo Android can give several JS wrappers the same cached native handle.
 * In SDK 54, releasing one wrapper can invalidate the JNI reference used by
 * the others; opening the same cached handle again does not repair it.
 * Keep ONE strong repository reference and ONE in-flight open for a runtime,
 * request a fresh native connection, and never retry an uncertain user write.
 * Expo issue #48999; #48995 (parallel statement lifecycle).
 */
export type DbFailure='native-handle'|'locked'|'storage';
export function databaseFailure(error:unknown):DbFailure{
 const message=error instanceof Error?error.message:typeof error==='string'?error:error&&typeof error==='object'&&'message' in error&&typeof error.message==='string'?error.message:'';
 if(/(?:NativeDatabase|NativeStatement)\.[\w]+/i.test(message)&&/NullPointerException|already released|closed resource|closed database|AccessClosedResourceException/i.test(message))return 'native-handle';
 if(/database is locked|SQLITE_BUSY|SQLITE_LOCKED/i.test(message))return 'locked';
 return 'storage';
}
export const isNativeDatabaseFailure=(e:unknown)=>databaseFailure(e)==='native-handle';
export const OPEN_STORAGE_MESSAGE='Alfred n’a pas pu ouvrir le stockage local. Tes données sont conservées. Réessaie dans un instant.';
export const UNCERTAIN_STORAGE_MESSAGE='Le stockage local est momentanément indisponible. Tes données sont conservées. Vérifie la dernière modification après réouverture avant de la refaire.';
/** Only a phase and fixed classification, never raw native errors, SQL,
 * bound values, database paths, financial data, or connected identities. */
export type DbDiagnostic={phase:'open'|'initialization'|'retry'|'close'|'refresh'|'mutation';kind:DbFailure;attempt?:number};
export function storageDiagnostic(event:DbDiagnostic){console.warn('[Alfred stockage]',event.phase,event.kind,event.attempt??'');}
interface Handle {closeAsync:()=>Promise<void>}
/** Generic for actual Expo connection and synthetic fault-injection tests.
 * Open/migration completes once per runtime. A failed initialization clears
 * the promise. A native-handle failure gets ONE automatic fresh retry;
 * schema, corruption, and disk errors are not retried in a loop.
 */
export class DatabaseBoot<H extends Handle,R>{
 private current:{handle:H;repository:R}|null=null;
 private pending:Promise<R>|null=null;
 private openHandle:()=>Promise<H>;
 private initialize:(h:H)=>Promise<R>;
 private diagnostic:(e:DbDiagnostic)=>void;
 constructor(openHandle:()=>Promise<H>,initialize:(h:H)=>Promise<R>,diagnostic:(e:DbDiagnostic)=>void=storageDiagnostic){this.openHandle=openHandle;this.initialize=initialize;this.diagnostic=diagnostic;}
 get():Promise<R>{
  if(this.pending)return this.pending;
  if(this.current)return Promise.resolve(this.current.repository);
  return this.launch();
 }
 /** Caller must have awaited the last database operation. The invalid JNI
  * wrapper is abandoned, not closed/called again. This NEVER deletes DB files. */
 discardInvalid(repository:R){
  if(this.current?.repository===repository)this.current=null;
 }
 recover(repository:R):Promise<R>{
  if(this.pending)return this.pending;
  this.discardInvalid(repository);return this.get();
 }
 private launch():Promise<R>{
  const run=Promise.resolve().then(async()=>{
   for(let attempt=1;attempt<=2;attempt++){
    let handle:H|null=null,phase:DbDiagnostic['phase']='open';
    try{
     handle=await this.openHandle();phase='initialization';
     const repository=await this.initialize(handle);
     this.current={handle,repository};return repository;
    }catch(error){
     const kind=databaseFailure(error);this.diagnostic({phase,kind,attempt});
     // If the native object itself is poisoned, calling closeAsync can hit
     // the same freed reference. Do not touch it. A healthy handle that
     // failed a migration is closed only after the awaited transaction ends.
     if(handle&&kind!=='native-handle')try{await handle.closeAsync();}catch(closeError){this.diagnostic({phase:'close',kind:databaseFailure(closeError),attempt});}
     if(kind==='native-handle'&&attempt===1){this.diagnostic({phase:'retry',kind,attempt});continue;}
     throw error;
    }
   }
   throw Error(OPEN_STORAGE_MESSAGE);
  });
  this.pending=run;
  const clear=()=>{if(this.pending===run)this.pending=null;};
  void run.then(clear,clear);
  return run;
 }
}
