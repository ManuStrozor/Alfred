#!/usr/bin/env python3
"""First install only. Run locally as the proprietor, never in CI or shared logs."""
import base64, hashlib, json, os, re, secrets, shutil, subprocess, sys
from pathlib import Path
from urllib.request import Request, urlopen

def enc(bits):
    return base64.urlsafe_b64encode(bits).decode().rstrip('=')

def main():
    if not sys.stdin.isatty() or not sys.stdout.isatty(): sys.exit('Utilise ton terminal privé.')
    cli=shutil.which('wrangler') or shutil.which('wrangler.cmd')
    if not cli: sys.exit('Installe Wrangler v4, puis exécute wrangler login.')
    os.chdir(Path(__file__).resolve().parent)
    url=input('Adresse https://alfred-bank.<ton-sous-domaine>.workers.dev : ').strip().rstrip('/')
    if not re.fullmatch(r'https://alfred-bank\.[a-z0-9-]+\.workers\.dev',url): sys.exit('Adresse workers.dev invalide.')
    app=input('ID public de ton application Enable Banking : ').strip()
    if not re.fullmatch(r'[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}',app): sys.exit('ID invalide.')
    mode=input('Clé Enable Banking : FICHIER local ou MIGRATION privée depuis ton ancien Alfred ? ').strip().upper()
    private=None
    if mode=='FICHIER':
        path=input('Chemin local vers ta clé PKCS#8 (ne colle pas la clé) : ').strip()
        try: private=Path(path).expanduser().read_text().strip()
        except OSError: sys.exit('Clé non lue.')
        if not re.fullmatch(r'-----BEGIN PRIVATE KEY-----\s+[A-Za-z0-9+/=\s]+-----END PRIVATE KEY-----',private): sys.exit('Clé PKCS#8 PEM attendue.')
    elif mode=='MIGRATION':
        print('Préparation sans clé privée : la banque restera désactivée tant que la migration personnelle ne sera pas terminée.')
    else: sys.exit('Aucun changement.')
    # A previous installation under either name is a migration, never a first install.
    for name in ('alfred','alfred-bank'):
        existing=subprocess.run([cli,'versions','list','--name',name,'--json'],capture_output=True,text=True)
        if existing.returncode==0: sys.exit('Worker '+name+' déjà utilisé. Aucun changement. Voir migration/RENOMMAGE-ALFRED-BANK.md.')
        # Never assume that DNS, authorization, quotas or account errors mean “not found”.
        if not re.search(r'\b10007\b',existing.stdout+existing.stderr): sys.exit('Absence du Worker non confirmée (10007 requis). Aucun changement. Vérifie le compte et le nom dans Cloudflare.')
    print('Créer le nouveau Worker alfred-bank + un Durable Object dans ton compte Cloudflare, sans toucher à tes services existants ?')
    if input('Tape exactement DEPLOYER pour continuer : ')!='DEPLOYER': sys.exit('Aucun changement.')
    token=enc(secrets.token_bytes(32));state=enc(secrets.token_bytes(32))
    kv={'OWNER_TOKEN_HASH':enc(hashlib.sha256(token.encode()).digest()),'STATE_KEY':state}
    if private is not None: kv['EB_PRIVATE_KEY']=private
    subprocess.run([cli,'deploy','--var','PUBLIC_ORIGIN:'+url,'--var','EB_APP_ID:'+app],check=True)
    done=subprocess.run([cli,'secret','bulk'],input=json.dumps(kv),capture_output=True,text=True)
    if done.returncode: sys.exit('Écriture des secrets non confirmée. Ne configure pas le téléphone ; vérifie le nouveau Worker dans Cloudflare. Aucun secret affiché.')
    print('Dans ton terminal privé uniquement, conserve maintenant cette clé d’appairage dans ton coffre :\n'+token)
    try:
        req=Request(url+'/api/status',data=b'{}',headers={'Content-Type':'application/json','Authorization':'Bearer '+token},method='POST')
        with urlopen(req,timeout=10) as r: ok=json.load(r).get('status')=='none'
    except Exception: ok=False
    print('Contrôle privé sans appel bancaire : '+('OK' if ok else 'non confirmé, vérifie le Worker et ses variables.'))
    if private is None: print('Il reste à installer le secret EB_PRIVATE_KEY sur ton Worker alfred-bank : voir CLE.md. Pas de connexion bancaire avant cette étape.')
    print('URL de retour à ajouter à ton application Enable Banking : '+url+'/callback')

if __name__=='__main__': main()
