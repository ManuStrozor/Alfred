// Add as a separate source file to the ORIGINAL Google project. Use a NEW private
// web deployment; never replace the production deployment. No trigger or bank call.
function alfredSignerOwner_(){
 const owner=PropertiesService.getScriptProperties().getProperty('ALFRED_MOBILE_SIGNER_OWNER');
 if(!owner||Session.getActiveUser().getEmail().toLowerCase()!==owner.trim().toLowerCase()||Session.getEffectiveUser().getEmail().toLowerCase()!==owner.trim().toLowerCase())throw Error('Propriétaire requis.');
}
function alfredMobileSignerPage_(e){
 alfredSignerOwner_();const ticket=e?.parameter?.ticket||'';
 if(!/^[a-f0-9-]{72}$/i.test(ticket))return HtmlService.createHtmlOutput('Invitation invalide. Recommencer depuis Alfred Banque.');
 return HtmlService.createHtmlOutput('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><h2>Alfred Banque</h2><p>Tu viens d’ouvrir « Autoriser la consultation privée » sur ton téléphone ? Autorise ton service Alfred à consulter Enable Banking pendant 24 minutes. Cette étape ne donne pas encore le consentement de la banque.</p><button id="go">Autoriser ma session mobile</button><p id="msg"></p><script>document.getElementById("go").onclick=function(){this.disabled=true;google.script.run.withSuccessHandler(()=>document.getElementById("msg").textContent="Service autorisé. Reviens dans Alfred Banque et actualise les comptes.").withFailureHandler(()=>document.getElementById("msg").textContent="Autorisation refusée. Vérifie la configuration ou recommence depuis ton téléphone.").alfredIssueMobileLease('+JSON.stringify(ticket)+');};</script>');
}
function alfredIssueMobileLease(ticket){
 alfredSignerOwner_();if(!/^[a-f0-9-]{72}$/i.test(ticket))throw Error('Invitation invalide.');
 const props=PropertiesService.getUserProperties(),kid=props.getProperty('EB_APP_ID'),key=props.getProperty('EB_PRIVATE_KEY');
 if(!kid||!key)throw Error('Application de production non configurée.');
 const enc=x=>Utilities.base64EncodeWebSafe(x).replace(/=+$/,''),iat=Math.floor(Date.now()/1000);
 const input=enc(JSON.stringify({alg:'RS256',typ:'JWT',kid}))+'.'+enc(JSON.stringify({iss:'enablebanking.com',aud:'api.enablebanking.com',iat,exp:iat+1440}));
 // No network endpoint chosen by the browser. Pin AlfredMobileRelay to the new
 // private server's reviewed NUMERIC library version. Never expose the bearer.
 try{return AlfredMobileRelay.alfredReceiveSignature(ticket,'Bearer '+input+'.'+enc(Utilities.computeRsaSha256Signature(input,key)))===true;}
 catch(_){throw Error('Passerelle refusée. Vérifier propriétaire, version et invitation.');}
}

// Optional first live test entirely from the owner's editor. Does not change doGet,
// Web deployments, calendar triggers or the existing bank consent.
function alfredAutoriserDepuisEditeur_(){
 alfredSignerOwner_();
 const t=AlfredMobileRelay.alfredBank('editorLease',{}).ticket;
 return alfredIssueMobileLease(t);
}
