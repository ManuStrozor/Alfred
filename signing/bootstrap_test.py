import os, base64, ctypes, hashlib, json, unittest, tempfile, subprocess
from pathlib import Path
from unittest.mock import patch
import bootstrap
class Tests(unittest.TestCase):
    def test_seal(self):
        lib=bootstrap.sodium();pub=ctypes.create_string_buffer(32);private=ctypes.create_string_buffer(32)
        self.assertEqual(lib.crypto_box_keypair(pub,private),0)
        dummy=b'factice';cipher=base64.b64decode(bootstrap.seal(dummy,base64.b64encode(pub.raw).decode()))
        out=ctypes.create_string_buffer(len(dummy))
        lib.crypto_box_seal_open.argtypes=[ctypes.c_void_p,ctypes.c_void_p,ctypes.c_ulonglong,ctypes.c_void_p,ctypes.c_void_p]
        self.assertEqual(lib.crypto_box_seal_open(out,cipher,len(cipher),pub,private),0)
        self.assertEqual(out.raw,dummy)
    def test_existing_rejected(self):
        with patch.object(bootstrap,'api',return_value=(200,{'total_count':1,'secrets':[{'name':bootstrap.NAME}]})):
            with self.assertRaises(bootstrap.Stop):bootstrap.ensure_empty('factice')
    def test_wrong_branch_rejected(self):
        with patch.object(bootstrap,'api',side_effect=[(200,{'name':bootstrap.TARGET,'deployment_branch_policy':{'custom_branch_policies':True}}),(200,{'total_count':1,'branch_policies':[{'type':'branch','name':'main'}]})]):
            with self.assertRaises(bootstrap.Stop):bootstrap.verify_environment('factice')
    def test_owner_policy(self):
        env={'name':bootstrap.TARGET,'deployment_branch_policy':{'custom_branch_policies':True,'protected_branches':False},'protection_rules':[{'type':'required_reviewers','reviewers':[{'reviewer':{'login':'ManuStrozor'}}]}],'can_admins_bypass':False}
        rules={'total_count':1,'branch_policies':[{'type':'branch','name':bootstrap.BRANCH}]}
        with patch.object(bootstrap,'api',side_effect=[(200,env),(200,rules)]):bootstrap.verify_environment('factice')
        env['can_admins_bypass']=True
        with patch.object(bootstrap,'api',side_effect=[(200,env),(200,rules)]):
            with self.assertRaises(bootstrap.Stop):bootstrap.verify_environment('factice')
    def test_generate_and_export_fake(self):
        fp,packed=bootstrap.pack_key();data=json.loads(packed)
        self.assertEqual(len(data['password']),64);self.assertEqual(fp,data['fingerprint'])
        # Test-only temporary key, never used for an APK or sent anywhere.
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'fake.p12';p.write_bytes(base64.b64decode(data['keystore']))
            e={**os.environ,'ALFRED_KEY_PASS':data['password']}
            cert=subprocess.run(['keytool','-exportcert','-keystore',str(p),'-alias','alfred','-storepass:env','ALFRED_KEY_PASS'],env=e,check=True,capture_output=True).stdout
            self.assertEqual(hashlib.sha256(cert).hexdigest(),fp)
if __name__=='__main__':unittest.main()
