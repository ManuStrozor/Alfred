import os, json, hashlib, subprocess, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
import sign
class Tests(unittest.TestCase):
    def metadata(self,cmd,*args,**kwargs):
        return subprocess.CompletedProcess(cmd,0,"package: name='fr.manu.alfred.banque' versionCode='19' versionName='0.4.2'\napplication-label:'Alfred'\n",'')
    def test_metadata(self):
        with patch.object(sign,'run',self.metadata):sign.metadata('aapt','test','0.4.2',19)
        with patch.object(sign,'run',self.metadata):
            with self.assertRaises(sign.Stop):sign.metadata('aapt','test','0.4.1',19)
    def test_reject_debug(self):
        def debug(cmd,*args,**kwargs):
            r=self.metadata(cmd);r.stdout+='application-debuggable\n';return r
        with patch.object(sign,'run',debug):
            with self.assertRaises(sign.Stop):sign.metadata('aapt','test','0.4.2',19)
    def test_wrong_hash(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);(root/'signing').mkdir();(root/'Alfred-0.4.2-unsigned.apk').write_bytes(b'factice')
            (root/'signing/release-request.json').write_text(json.dumps({'version':'0.4.2','version_code':19,'sha256':'a'*64}))
            with patch.object(sign.sys,'argv',['sign.py',d,d,d]):
                with self.assertRaises(sign.Stop):sign.main()
    def test_same_certificate_and_no_secret_in_output(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);(root/'signing').mkdir();apk=root/'Alfred-0.4.2-unsigned.apk';apk.write_bytes(b'factice')
            fp='b'*64
            sha=hashlib.sha256(apk.read_bytes()).hexdigest();(root/'signing/release-request.json').write_text(json.dumps({'version':'0.4.2','version_code':19,'sha256':sha,'certificate_sha256':fp}))
            packed=json.dumps({'format':1,'keystore':'QUJD','password':'X'*64,'fingerprint':fp})
            def runner(cmd,env=None):
                tool=Path(cmd[0]).name
                if tool=='aapt':return self.metadata(cmd)
                if tool=='zipalign':return subprocess.CompletedProcess(cmd,0,'','')
                if cmd[1]=='verify' and str(cmd[-1]).endswith('-unsigned.apk'):return subprocess.CompletedProcess(cmd,1,'','')
                if cmd[1]=='sign':
                    self.assertNotIn('ALFRED_ANDROID_SIGNING_JSON',env)
                    self.assertEqual(env['ALFRED_KEY_PASS'],'X'*64)
                    Path(cmd[cmd.index('--out')+1]).write_bytes(b'signed')
                    return subprocess.CompletedProcess(cmd,0,'','')
                return subprocess.CompletedProcess(cmd,0,'Signer #1 certificate DN: CN=Alfred Release\nSigner #1 certificate SHA-256 digest: '+fp+'\n','')
            with patch.dict(os.environ,{'ALFRED_ANDROID_SIGNING_JSON':packed}),patch.object(sign.sys,'argv',['sign.py',d,d,d]),patch.object(sign,'run',runner):
                sign.main()
            self.assertTrue((root/'Alfred-0.4.2.apk.sha256').exists())
            self.assertEqual(len([p for p in root.iterdir() if p.suffix=='.p12']),0)
if __name__=='__main__':unittest.main()
