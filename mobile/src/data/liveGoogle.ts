import {GoogleSignin} from '@react-native-google-signin/google-signin';
export const deploymentOK=(v:string)=>/^[a-zA-Z0-9_-]{20,200}$/.test(v);
const scopes=['https://www.googleapis.com/auth/script.external_request','https://www.googleapis.com/auth/userinfo.email'];
let configured=false;
export async function login(){
 if(!configured){GoogleSignin.configure({scopes,offlineAccess:false});configured=true;}
 await GoogleSignin.hasPlayServices();const res=await GoogleSignin.signIn();
 if(res.type!=='success')throw Error('Connexion Google annulée.');
 if(!scopes.every(x=>res.data.scopes.includes(x)))throw Error('Les deux autorisations Google du service privé sont nécessaires.');
}
export async function rpc(id:string,action:'lease'|'banks'|'status'|'begin'|'sync'|'revoke',arg:object={}){
 if(!deploymentOK(id))throw Error('Identifiant du déploiement API privé invalide.');
 const {accessToken}=await GoogleSignin.getTokens();
 const resp=await fetch('https://script.googleapis.com/v1/scripts/'+id+':run',{method:'POST',headers:{Authorization:'Bearer '+accessToken,'Content-Type':'application/json'},body:JSON.stringify({function:'alfredBank',parameters:[action,arg],devMode:false})});
 if(!resp.ok)throw Error(resp.status===403?'Google refuse l’accès. Vérifier propriétaire, projet Cloud et déploiement API privé.':'API Google indisponible ('+resp.status+').');
 const body=await resp.json();if(body.error){
   const msg=String(body.error?.details?.[0]?.errorMessage||'').replace(/^Error: /,'');
   const safe=/^(?:Ouvrir la passerelle privée pour autoriser la lecture\.|Configurer la passerelle privée du signataire\.|Compte Google propriétaire requis\.|Configurer le retour privé du déploiement bancaire\.|Configuration Enable Banking absente pour ce compte Google\.|L’application de production existante doit être active en lecture AIS\.|Autoriser l’URL exacte du retour privé dans Enable Banking\.|Aucun consentement actif pour ce compte\.|Révoquer la précédente autorisation mobile avant de continuer\.|La banque ne donne pas un solde comptabilisé non ambigu\.|Référence bancaire stable absente\.|Enable Banking : HTTP \d{3}\.)$/;
   throw Error(safe.test(msg)?msg:'Lecture refusée ou relevé incompatible. Aucun changement dans le budget.');
 }
 if(body.done!==true || !body.response?.result)throw Error('Réponse incomplète du déploiement.');
 return body.response.result;
}
