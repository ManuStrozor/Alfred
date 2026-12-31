#!/usr/bin/env python3
"""Build/check the portable private Alfred plugin, without any API call.

The allowlisted source assets are the only entries; the package never includes
the server implementation, local data, user credentials or a relay secret.
This validates the offline packaging contract, not the live MCP endpoint.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import struct
from zipfile import ZipFile, ZipInfo, ZIP_STORED

HERE = Path(__file__).resolve().parent
LOGO = HERE.parent / "mobile" / "assets" / "alfred-icon.png"
FILES = ("plugin.json", "mcp.json", "assets/logo.png")
ENDPOINT = "https://alfred-mcp.manustrozor.workers.dev/mcp"
SCOPES = ["alfred:read", "alfred:propose"]


def require(condition, message):
    if not condition:
        raise ValueError(message)


def validate(entries):
    require(set(entries) == set(FILES), "Archive : seuls les trois fichiers déclarés sont admis")
    plugin, mcp = [json.loads(entries[name].decode("utf-8")) for name in FILES[:2]]
    require(set(plugin) == {"$schema", "name", "version", "description", "author", "extensions"}, "Manifeste portable inattendu")
    require(plugin["$schema"] == "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json", "Version du schéma")
    require(re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", plugin["name"]) and len(plugin["name"]) <= 64, "Nom du paquet")
    require(re.fullmatch(r"(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)", plugin["version"]), "Version semver")
    require(plugin["description"].strip() and set(plugin["author"]) == {"name"}, "Métadonnées auteur")
    require(set(plugin["extensions"]) == {"com.openai"}, "Extension interface")
    interface = plugin["extensions"]["com.openai"]["interface"]
    require(set(interface) == {"displayName","shortDescription","longDescription","developerName","category","capabilities","defaultPrompt","logo","composerIcon"}, "Métadonnées interface")
    require(interface["displayName"] == "Alfred" and 0 < len(interface["shortDescription"]) <= 30, "Identité affichée")
    require(interface["category"] == "Finance" and interface["capabilities"] == [], "Catégorie/capacités")
    require(not any("démo" in str(x).lower() or "demo" in str(x).lower() for x in [plugin["description"],interface["shortDescription"],interface["longDescription"]]), "Description obsolète")
    require(interface["logo"] == interface["composerIcon"] == "./assets/logo.png", "Icône du paquet")
    logo = entries["assets/logo.png"]
    require(24 <= len(logo) <= 5*1024*1024 and logo[:8] == b"\x89PNG\r\n\x1a\n" and logo[12:16] == b"IHDR", "PNG requis")
    w, h = struct.unpack(">II", logo[16:24])
    require(w == h and 48 <= w <= 4096, "PNG carré 48–4096 px")
    require(logo == LOGO.read_bytes(), "Le logo doit être l'icône Alfred par défaut")
    require(set(mcp) == {"$schema","mcpServers"} and mcp["$schema"] == "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json", "Manifeste MCP")
    require(set(mcp["mcpServers"]) == {plugin["name"]}, "Un seul serveur MCP")
    s = mcp["mcpServers"][plugin["name"]]
    require(set(s) == {"type","url","extensions"} and s["type"]=="streamable-http" and s["url"]==ENDPOINT, "Destination MCP fixe")
    require(s["extensions"] == {"com.openai":{"auth":{"type":"oauth","client":{"mode":"dcr"},"baseScopes":[SCOPES[0]],"defaultScopes":SCOPES}}}, "OAuth DCR et scopes exacts, aucune clé ni en-tête statique")
    return plugin


def build(path):
    path = Path(path).resolve()
    require(path.suffix == ".zip" and HERE not in path.parents, "ZIP hors du dossier source")
    entries = {name:(HERE / name).read_bytes() for name in FILES[:2]}
    entries["assets/logo.png"] = LOGO.read_bytes()
    validate(entries)
    path.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(path, "w", compression=ZIP_STORED) as z:
        for name in FILES:
            item = ZipInfo(name, date_time=(1980,1,1,0,0,0))
            item.create_system = 3
            item.external_attr = 0o100644 << 16
            z.writestr(item, entries[name])
    return check(path)


def check(path):
    with ZipFile(path) as z:
        names = z.namelist()
        require(len(names) == len(FILES) and set(names) == set(FILES),"Racine ZIP : aucun dossier superflu, doublon ou fichier non prévu")
        require(all(not i.is_dir() and i.file_size <= 5*1024*1024 for i in z.infolist()), "Entrée ZIP trop volumineuse")
        require(z.testzip() is None, "Intégrité ZIP")
        manifest = validate({name:z.read(name) for name in names})
    return {"package":manifest["name"],"version":manifest["version"],"files":list(FILES),"sha256":hashlib.sha256(Path(path).read_bytes()).hexdigest(),"status":"offline-validated"}


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("zip",type=Path)
    parser.add_argument("--check", action="store_true",help="Vérifier un ZIP déjà produit")
    args=parser.parse_args()
    print(json.dumps(check(args.zip) if args.check else build(args.zip),ensure_ascii=False))
