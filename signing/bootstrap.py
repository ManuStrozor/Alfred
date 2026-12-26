"""One-time owner-authorized provisioning. No unencrypted secret leaves this process."""
import base64, ctypes, ctypes.util, hashlib, json, os, re, secrets, subprocess, tempfile, urllib.request, urllib.error, sys
from pathlib import Path
REPO='ManuStrozor/Alfred'
TARGET='alfred-release-signing'
BRANCH='android/alfred-release-signing'
NAME='ALFRED_ANDROID_SIGNING_JSON'
API='https://api.github.com/repos/'+REPO+'/environments/'+TARGET
class Stop(Exception): pass
class NeverRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
def api(token,path='',method='GET',body=None):
    req=urllib.request.Request(API+path,method=method,headers={'Accept':'application/vnd.github+json','Authorization':'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},data=None if body is None else json.dumps(body).encode())
    with urllib.request.build_opener(NeverRedirect()).open(req,timeout=30) as r:
        raw=r.read()
        return r.status,json.loads(raw) if raw else {}
def verify_environment(token):
    _,env=api(token)
    policy=env.get('deployment_branch_policy') or {}
    if env.get('name')!=TARGET or not policy.get('custom_branch_policies') or policy.get('protected_branches'): raise Stop('Environnement non restreint.')
    _,pol=api(token,'/deployment-branch-policies')
    rules=pol.get('branch_policies',[])
    if pol.get('total_count')!=1 or len(rules)!=1 or rules[0].get('name')!=BRANCH or rules[0].get('type')!='branch': raise Stop('Branche de signature non isolée.')
    reviewers=[r for r in env.get('protection_rules',[]) if r.get('type')=='required_reviewers']
    if not any(item.get('reviewer',{}).get('login','').lower()=='manustrozor' for row in reviewers for item in row.get('reviewers',[])): raise Stop('Validation du propriétaire non configurée.')
    if env.get('can_admins_bypass') is True: raise Stop('Contournement administrateur non désactivé.')
def ensure_empty(token):
    _,data=api(token,'/secrets')
    if data.get('total_count')!=0 or data.get('secrets')!=[]: raise Stop('Un secret existe déjà, aucun remplacement.')
def pack_key():
    password=secrets.token_urlsafe(48)
    child={k:v for k,v in os.environ.items() if k not in ('GH_ENV_ADMIN_TOKEN','GH_TOKEN','GITHUB_TOKEN')}
    child['ALFRED_KEY_PASS']=password
    with tempfile.TemporaryDirectory(prefix='alfred-sign-private-') as tmp:
        p=Path(tmp)/'alfred.p12'
        subprocess.run(['keytool','-genkeypair','-keystore',str(p),'-storetype','PKCS12','-alias','alfred','-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=Alfred Release','-storepass:env','ALFRED_KEY_PASS','-keypass:env','ALFRED_KEY_PASS','-noprompt'],env=child,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,check=True)
        cert=subprocess.run(['keytool','-exportcert','-keystore',str(p),'-storetype','PKCS12','-alias','alfred','-storepass:env','ALFRED_KEY_PASS'],env=child,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,check=True).stdout
        fingerprint=hashlib.sha256(cert).hexdigest()
        payload=json.dumps({'format':1,'keystore':base64.b64encode(p.read_bytes()).decode('ascii'),'password':password,'fingerprint':fingerprint},separators=(',',':')).encode()
    return fingerprint,payload
def sodium():
    lib=ctypes.CDLL(ctypes.util.find_library('sodium') or 'libsodium.so.23')
    if lib.sodium_init()<0: raise Stop('LibSodium indisponible.')
    lib.crypto_box_seal.argtypes=[ctypes.c_void_p,ctypes.c_void_p,ctypes.c_ulonglong,ctypes.c_void_p]
    lib.crypto_box_seal.restype=ctypes.c_int
    return lib
def seal(payload,key):
    key=base64.b64decode(key,validate=True)
    if len(key)!=32: raise Stop('Clé publique GitHub invalide.')
    out=ctypes.create_string_buffer(len(payload)+48)
    if sodium().crypto_box_seal(out,payload,len(payload),key)!=0: raise Stop('Chiffrement GitHub impossible.')
    return base64.b64encode(out.raw).decode('ascii')
def main():
    token=os.environ.get('GH_ENV_ADMIN_TOKEN','')
    if not token: raise Stop('Jeton temporaire manquant.')
    verify_environment(token);ensure_empty(token)
    _,public=api(token,'/secrets/public-key')
    fingerprint,payload=pack_key()
    ensure_empty(token)
    status,_=api(token,'/secrets/'+NAME,method='PUT',body={'encrypted_value':seal(payload,public['key']),'key_id':public['key_id']})
    if status!=201: raise Stop('Création de la clé non confirmée. Ne pas relancer.')
    _,after=api(token,'/secrets')
    if after.get('total_count')!=1 or [s['name'] for s in after.get('secrets',[])]!=[NAME]: raise Stop('Vérification du nom du secret non confirmée.')
    print('Identité de signature créée : empreinte publique SHA-256 '+fingerprint)
if __name__=='__main__':
    try: main()
    except Stop as e: print(str(e),file=sys.stderr);sys.exit(1)
    except Exception: print('Initialisation non confirmée. Vérifier seulement le nom du secret ; aucune valeur affichée.',file=sys.stderr);sys.exit(1)
