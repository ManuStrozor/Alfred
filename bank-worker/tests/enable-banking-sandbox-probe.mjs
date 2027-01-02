// Local developer tool; not a public service or an Android banking connection.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { credentials, sandboxClient } from './enable-banking-sandbox-adapter.mjs';

const callback='http://127.0.0.1:38765/alfred/sandbox/callback';
function fromEnvironment(){
  const appId=process.env.ALFRED_EB_SANDBOX_ID, keyFile=process.env.ALFRED_EB_SANDBOX_PEM_FILE;
  if(!appId || !keyFile)throw new Error('Configurer une application SANDBOX et sa clé côté serveur ; aucun appel effectué.');
  return readFile(keyFile).then(pem=>sandboxClient({appId,token:credentials(appId,pem),callback}));
}
export async function run({client=fromEnvironment(),open=url=>console.log('Autorisation de TEST : ouvrir sur cette même machine, ne choisir que le jeu SYNTHÉTIQUE :\n'+url), report=console.log}={}){
  client=await client;
  let done,fail;const receipt=new Promise((ok,no)=>{done=ok;fail=no});receipt.catch(()=>{});
  const server=createServer((req,res)=>{
    res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Security-Policy',"default-src 'none'");
    if(req.headers.host!=='127.0.0.1:38765' || req.method!=='GET'){res.writeHead(404).end();return;}
    const url=new URL(req.url,callback);
    if(url.pathname!=='/alfred/sandbox/callback'){res.writeHead(404).end();return;}
    client.complete(url.searchParams.get('state'),url.searchParams.get('code'),url.searchParams.get('error'))
      .then(()=>{res.end('Autorisation de test recue. Vous pouvez fermer cet onglet.');done();})
      .catch(e=>{res.writeHead(400).end('Retour ignore ou consentement refuse.');if(e.message!=='Retour de consentement invalide ou expiré')fail(e);});
  });
  let timer;const cancel=()=>fail(new Error('Essai interrompu'));
  try{
    server.listen(38765,'127.0.0.1');await once(server,'listening');
    process.once('SIGINT',cancel);process.once('SIGTERM',cancel);
    await open(await client.begin());
    timer=setTimeout(()=>fail(new Error('Consentement expiré')),600000);
    await receipt;clearTimeout(timer);
    const a=await client.sync(),b=await client.sync();
    const stable=x=>JSON.stringify([x.balanceCents,x.transactions.slice().sort((i,j)=>i.ref.localeCompare(j.ref))]);
    if(stable(a)!==stable(b))throw new Error('Les deux relevés de test diffèrent.');
    report('Deux lectures identiques : %d opérations, solde comptable fictif %s %s.',b.transactions.length,(b.balanceCents/100).toFixed(2),b.currency);
  }finally{
    clearTimeout(timer);
    try{await client.revoke();}catch{throw new Error('Révocation non confirmée. Vérifier la session de test chez le fournisseur.');}
    finally{server.close();server.closeAllConnections();process.removeListener('SIGINT',cancel);process.removeListener('SIGTERM',cancel);}
  }
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error(e.message);process.exitCode=1;});
