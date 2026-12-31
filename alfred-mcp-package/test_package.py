import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile
from build_package import build, check, validate, FILES, HERE, LOGO


class PackTests(unittest.TestCase):
    def test_exact_root_deterministic_brand_and_auth(self):
        with TemporaryDirectory() as tmp:
            a, b = [Path(tmp)/name for name in ["alfred-mcp.zip","copy.zip"]]
            self.assertEqual(build(a), build(b))
            self.assertEqual(a.read_bytes(), b.read_bytes())
            with ZipFile(a) as z:
                self.assertEqual(tuple(z.namelist()), FILES)
                self.assertEqual(z.read("assets/logo.png"), LOGO.read_bytes())
            self.assertEqual(check(a)["status"], "offline-validated")

    def test_reject_arbitrary_endpoint_secret_and_extra_file(self):
        entries={name:(HERE/name).read_bytes() for name in FILES[:2]}
        entries["assets/logo.png"]=LOGO.read_bytes()
        manifest=json.loads(entries["mcp.json"])
        manifest["mcpServers"]["alfred-mcp"]["url"]="https://example.invalid/mcp"
        with self.assertRaises(ValueError):
            validate({**entries,"mcp.json":json.dumps(manifest).encode()})
        manifest=json.loads(entries["mcp.json"])
        manifest["mcpServers"]["alfred-mcp"]["headers"]={"Authorization":"fake-secret"}
        with self.assertRaises(ValueError):
            validate({**entries,"mcp.json":json.dumps(manifest).encode()})
        with self.assertRaises(ValueError):
            validate({**entries,"fake-credentials.json":b"{}"})


if __name__ == "__main__":
    unittest.main()
