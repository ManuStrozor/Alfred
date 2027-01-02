"""Owner-flow checks with fake Wrangler and no remote calls or bank credentials."""
import contextlib, importlib.util, io, json, os, sys, unittest
from pathlib import Path
from unittest.mock import patch, Mock
p=Path(__file__).resolve().parents[1]/'activer.py'
spec=importlib.util.spec_from_file_location('activer',p)
a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
ORIGIN='https://alfred-bank.exemple.workers.dev'; APP='00000000-0000-0000-0000-000000000001'
class Activation(unittest.TestCase):
    def invoke(self, inputs, exists=False):
        calls=[]
        def execute(args,**kw):
            calls.append((args,kw.get('input')))
            if 'versions' in args: return Mock(returncode=0 if exists else 1,stdout='',stderr='10007')
            return Mock(returncode=0)
        tty=io.StringIO();tty.isatty=lambda:True
        with patch.object(a.sys,'stdin',tty),patch.object(a.sys,'stdout',tty),patch.object(a.os,'chdir'),patch.object(a.shutil,'which',return_value='wrangler'),patch('builtins.input',side_effect=inputs),patch.object(a.subprocess,'run',side_effect=execute),patch.object(a,'urlopen',side_effect=OSError):
            try: a.main()
            except SystemExit as error: return calls,str(error)
        return calls,tty.getvalue()
    def test_migration_reserves_no_bank_secret(self):
        calls,msg=self.invoke([ORIGIN,APP,'MIGRATION','DEPLOYER'])
        self.assertIn('secret EB_PRIVATE_KEY',msg)
        self.assertEqual({'OWNER_TOKEN_HASH','STATE_KEY'},set(json.loads(calls[-1][1])))
        self.assertIn('PUBLIC_ORIGIN:'+ORIGIN,calls[-2][0])
        self.assertIn('EB_APP_ID:'+APP,calls[-2][0])
    def test_existing_worker_untouched(self):
        calls,msg=self.invoke([ORIGIN,APP,'MIGRATION'],exists=True)
        self.assertEqual(1,len(calls));self.assertIn('Aucun changement',msg)
    def test_confirmation_required(self):
        calls,msg=self.invoke([ORIGIN,APP,'MIGRATION','NON'])
        self.assertEqual(2,len(calls));self.assertIn('Aucun changement',msg)
    def test_wrong_target_is_rejected(self):
        calls,msg=self.invoke(['https://ailleurs.exemple.workers.dev'])
        self.assertEqual([],calls);self.assertIn('invalide',msg)
if __name__=='__main__':unittest.main()
