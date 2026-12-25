// Server-only. One instance per tester; no exports to the Expo project.
import { randomUUID, createPrivateKey, sign } from 'node:crypto';

const origin = 'https://api.enablebanking.com';
const bank = Object.freeze({name:'Mock ASPSP',country:'FR'});
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const allow = (value, message) => {if (!value) throw new Error(message);};
const b64 = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');

export function credentials(appId, pem, now = Date.now) {
  allow(uuid.test(appId),'Identifiant d’application invalide');
  const key = createPrivateKey(pem);
  allow(key.asymmetricKeyType==='rsa' && key.asymmetricKeyDetails.modulusLength>=2048,'Clé applicative incompatible');
  return () => {
    const iat = Math.floor(now()/1000);
    const input = b64({alg:'RS256',typ:'JWT',kid:appId})+'.'+b64({iss:'enablebanking.com',aud:'api.enablebanking.com',iat,exp:iat+300});
    return input+'.'+sign('RSA-SHA256',Buffer.from(input),key).toString('base64url');
  };
}
function cents(value,currency) {
  allow(value?.currency===currency && /^-?\d{1,12}(?:\.\d{1,2})?$/.test(value.amount),'Montant ou devise non pris en charge');
  const s = String(value.amount), [whole, frac=''] = s.replace(/^-/,'').split('.');
  return (s.startsWith('-')?-1:1)*(Number(whole)*100+Number(frac.padEnd(2,'0')));
}
function row(tx,currency) {
  const ref = tx.entry_reference;
  allow(typeof ref==='string' && ref.length>0 && ref.length<=512,'Opération sans référence stable');
  allow(['DBIT','CRDT'].includes(tx.credit_debit_indicator),'Sens inconnu');
  const day=tx.booking_date;
  allow(typeof day==='string' && /^\d{4}-\d{2}-\d{2}$/.test(day),'Date comptable absente');
  const amt=cents(tx.transaction_amount,currency);
  allow(amt>=0,'Montant signé ambigu');
  return {ref, day, cents:amt*(tx.credit_debit_indicator==='DBIT'?-1:1)};
}
export function sandboxClient({appId,token,callback,fetcher=fetch,now=Date.now,stateId=randomUUID}) {
  const cb = new URL(callback);
  allow((cb.protocol==='https:' || (cb.protocol==='http:' && ['localhost','127.0.0.1'].includes(cb.hostname))) && !cb.username && !cb.password && !cb.search && !cb.hash,'Callback non autorisé');
  let pending=null, session=null, uid=null, currency=null, expires=0, last=null, busy=false;
  async function req(path,method='GET',body) {
    const res=await fetcher(origin+path,{method,headers:{Authorization:'Bearer '+token(),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(15000)});
    if (!res.ok) throw Object.assign(new Error('Fournisseur : HTTP '+res.status),{status:res.status});
    return method==='DELETE'?null:await res.json();
  }
  async function sandboxOnly(){
    const a=await req('/application');
    allow(a.environment==='SANDBOX' && a.active===true && a.kid===appId && a.services?.includes('AIS') && a.redirect_urls?.includes(callback),'Application inactive, non sandbox ou callback non autorisé');
  }
  async function exclusive(f) {
    allow(!busy,'Opération en cours'); busy=true;
    try{return await f();}finally{busy=false;}
  }
  return {
    // All operations are serialized; state can be consumed only once.
    begin:()=>exclusive(async()=>{
      allow(!session,'Révoquer la session précédente');
      pending=null;
      await sandboxOnly();
      const catalog=await req('/aspsps?country=FR&service=AIS');
      allow(catalog.aspsps?.some(x=>x.name===bank.name && x.country===bank.country),'Banque fictive FR non configurée');
      const state=stateId(),until=now()+24*3600000;
      const reply=await req('/auth','POST',{aspsp:bank,state,redirect_url:callback,psu_type:'personal',access:{valid_until:new Date(until).toISOString(),balances:true,transactions:true}});
      const url=new URL(reply.url);
      allow(url.origin==='https://auth.enablebanking.com' && !url.username && !url.password,'Domaine de consentement inattendu');
      pending={state,deadline:now()+10*60000,until};
      return url.href;
    }),
    complete:(state,code,error)=>exclusive(async()=>{
      allow(pending && pending.state===state && now()<pending.deadline,'Retour de consentement invalide ou expiré');
      const p=pending; pending=null;
      allow(!error && typeof code==='string' && code.length>0 && code.length<=2048,'Consentement refusé ou absent');
      const s=await req('/sessions','POST',{code});
      allow(uuid.test(s.session_id),'Session fournisseur invalide');
      session=s.session_id; // Keep for revocation even if following validation fails.
      allow(s.aspsp?.name===bank.name && s.aspsp?.country===bank.country,'Établissement inattendu');
      const list=s.accounts?.filter(a=>['EUR','DKK'].includes(a.currency) && uuid.test(a.uid))||[];
      allow(list.length===1,'Le scénario nécessite exactement un compte fictif en EUR ou DKK');
      const end=Date.parse(s.access?.valid_until);
      allow(Number.isFinite(end) && end>now(),'Consentement déjà expiré');
      uid=list[0].uid; currency=list[0].currency; expires=Math.min(end,p.until);
    }),
    sync:()=>exclusive(async()=>{
      allow(session && uid && now()<expires,'Aucune session sandbox active');
      await sandboxOnly();
      const path='/accounts/'+uid;
      const balances=(await req(path+'/balances')).balances;
      allow(Array.isArray(balances),'Solde absent');
      const eligible=balances.filter(b=>b.balance_amount?.currency===currency);
      const type=['CLBD','ITBD'].find(t=>eligible.some(b=>b.balance_type===t));
      const booked=eligible.filter(b=>type && b.balance_type===type);
      allow(booked.length===1,'Solde comptable absent ou ambigu');
      const balanceCents=cents(booked[0].balance_amount,currency);
      const rows=new Map(), seen=new Set(); let pageKey=null;
      for(let page=0; ;page++){
        allow(page<100,'Trop de pages ; dernier relevé conservé');
        const q=new URLSearchParams({transaction_status:'BOOK'}); if(pageKey) q.set('continuation_key',pageKey);
        const data=await req(path+'/transactions?'+q);
        allow(Array.isArray(data.transactions),'Page d’opérations invalide');
        for(const t of data.transactions){
          if(t.status && t.status!=='BOOK')continue;
          const item=row(t,currency), previous=rows.get(item.ref);
          allow(!previous || (previous.day===item.day && previous.cents===item.cents),'Référence dupliquée incompatible');
          rows.set(item.ref,item); allow(rows.size<=10000,'Relevé trop volumineux');
        }
        pageKey=data.continuation_key;
        if(!pageKey)break;
        allow(typeof pageKey==='string' && pageKey.length<=4096 && !seen.has(pageKey),'Pagination invalide');seen.add(pageKey);
      }
      last={currency,balanceCents,transactions:[...rows.values()],asOf:new Date(now()).toISOString()};
      return structuredClone(last);
    }),
    snapshot:()=>structuredClone(last),
    revoke:()=>exclusive(async()=>{
      pending=null;
      if(session){try{await req('/sessions/'+session,'DELETE');}catch(e){if(e.status!==404)throw e;}}
      session=null;uid=null;currency=null;expires=0;last=null;
    }),
  };
}
