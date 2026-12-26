"""Validate the approved unsigned APK and sign using a protected environment credential."""
import base64, hashlib, json, os, re, subprocess, sys, tempfile
from pathlib import Path
PACKAGE='fr.manu.alfred.banque'
class Stop(Exception): pass
def check(ok,why):
    if not ok: raise Stop(why)
def digest(path): return hashlib.sha256(path.read_bytes()).hexdigest()
def run(args,env=None):
    return subprocess.run([str(x) for x in args],env=env,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=False,text=True)
def metadata(aapt,apk,version,version_code):
    r=run([aapt,'dump','badging',apk])
    check(r.returncode==0,'Impossible de lire le manifeste.')
    check("package: name='"+PACKAGE+"' versionCode='"+str(version_code)+"' versionName='"+version+"'" in r.stdout,'Identité Android non conforme.')
    check("application-label:'Alfred'" in r.stdout and re.search(r'^application-debuggable',r.stdout,re.M) is None,'Nom ou mode débogage non conforme.')
def main():
    root=Path(sys.argv[1]); tools=Path(sys.argv[2]); output=Path(sys.argv[3])
    req=json.loads((root/'signing/release-request.json').read_text())
    version=req['version'];code=req['version_code'];sha=req['sha256']
    check(re.fullmatch(r'\d+\.\d+\.\d+',version) is not None and isinstance(code,int) and code>0 and re.fullmatch(r'[0-9a-f]{64}',sha) is not None,'Provenance invalide.')
    apk=output/('Alfred-'+version+'-unsigned.apk');signed=output/('Alfred-'+version+'.apk')
    check(digest(apk)==sha,'Empreinte de l’APK non conforme.')
    signer=tools/'apksigner';align=tools/'zipalign';aapt=tools/'aapt'
    metadata(aapt,apk,version,code)
    check(run([align,'-c','-P','16','4',apk]).returncode==0,'APK non alignée.')
    check(run([signer,'verify',apk]).returncode!=0,'APK déjà signée : refus.')
    packed=json.loads(os.environ['ALFRED_ANDROID_SIGNING_JSON'])
    check(packed.get('format')==1 and re.fullmatch(r'[a-zA-Z0-9_-]{64}',packed.get('password','')) is not None and re.fullmatch(r'[a-f0-9]{64}',packed.get('fingerprint','')) is not None,'Identité de signature inaccessible.')
    check(re.fullmatch(r'[a-f0-9]{64}',req.get('certificate_sha256','')) is not None and packed['fingerprint']==req['certificate_sha256'],'Certificat différent du certificat de référence.')
    child={k:v for k,v in os.environ.items() if k not in ('ALFRED_ANDROID_SIGNING_JSON','GH_TOKEN','GITHUB_TOKEN')}
    child['ALFRED_KEY_PASS']=packed['password']
    with tempfile.TemporaryDirectory(prefix='alfred-keystore-') as tmp:
        p=Path(tmp)/'alfred.p12';p.write_bytes(base64.b64decode(packed['keystore'],validate=True));p.chmod(0o600)
        check(run([signer,'sign','--ks',p,'--ks-type','PKCS12','--ks-key-alias','alfred','--ks-pass','env:ALFRED_KEY_PASS','--key-pass','env:ALFRED_KEY_PASS','--out',signed,apk],child).returncode==0,'Signature impossible.')
    r=run([signer,'verify','--verbose','--print-certs',signed])
    check(r.returncode==0,'Vérification signature échouée.')
    fp=re.search(r'Signer #1 certificate SHA-256 digest: ([a-fA-F0-9:]+)',r.stdout)
    check(fp is not None and fp[1].lower().replace(':','')==packed['fingerprint'],'Certificat différent du certificat de signature prévu.')
    check('CN=Alfred Release' in r.stdout and 'CN=Android Debug' not in r.stdout,'Certificat de démo interdit.')
    check(len(re.findall(r'Signer #\d+ certificate SHA-256 digest:',r.stdout))==1,'Nombre de signataires inattendu.')
    metadata(aapt,signed,version,code)
    check(run([align,'-c','-P','16','4',signed]).returncode==0,'APK signée non alignée.')
    (output/(signed.name+'.sha256')).write_text(digest(signed)+'  '+signed.name+'\n')
    print('APK Alfred validée, empreinte publique du certificat SHA-256 : '+packed['fingerprint'])
if __name__=='__main__':
    try: main()
    except Stop as e: print(str(e),file=sys.stderr);sys.exit(1)
    except Exception: print('Signature non confirmée ; aucune donnée confidentielle affichée.',file=sys.stderr);sys.exit(1)
