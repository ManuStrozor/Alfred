# Alfred — état actuel

Dernière vérification : **2 janvier 2027**. Cette fiche décrit uniquement la production vérifiée et les validations encore ouvertes. Les fonctionnalités sont documentées dans les [fiches métier](../index.md), les demandes à venir dans la [feuille de route](roadmap.md).

## Production

- **Android 0.16.6** (code 92), [APK signée](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.16.6-73/Alfred-0.16.6.apk) installée par le propriétaire. [Source exacte](https://github.com/ManuStrozor/Alfred/commit/37cfd004b52549caca311eb98c253dc72a6e5b01), [build 111](https://github.com/ManuStrozor/Alfred/actions/runs/53225050048), [signature 73](https://github.com/ManuStrozor/Alfred/actions/runs/53225857133) réussis ; provenance, certificat et intégrité vérifiés.
- **Banque** : Worker `alfred` 0.15.1, AIS en lecture seule.
- **ChatGPT** : unique plugin privé Alfred, MCP `alfred-mcp` 0.16.5, relais `alfred-mcp-relay` 0.16.2 et passerelle privée existante. Les anciens services sont retirés. Voir le [contrat](chatgpt.md) et les [instantanés](instantanes.md). Aucun changement de service avec Android 0.16.6.

## Vérifié et à confirmer

- Tests 0.16.6 : 532 tests mobiles, typage, gestes JVM et 12 tests de compatibilité MCP ; [CI MCP](https://github.com/ManuStrozor/Alfred/actions/runs/53225050059) réussie. Sur téléphone, installation, rapprochement rétroactif et cohérence du disponible et du rythme confirmés.
- Restent à confirmer sur téléphone : transitions avec/sans ombres, gestes de réorganisation et fermeture, première notification réelle d’échéance. Les tests synthétiques ne démontrent pas le rendu physique.
- Échéanciers MCP reportés ; ne pas publier ni signer le candidat complet abandonné (build 110).
- **Candidat 0.16.7**, code 93 : [source](https://github.com/ManuStrozor/Alfred/commit/bb48973b1bda127bf2cf9725e78d94e77d703613), [build 112](https://github.com/ManuStrozor/Alfred/actions/runs/53235343644) et [CI MCP](https://github.com/ManuStrozor/Alfred/actions/runs/53235343634) réussis. APK non signée publiée, tag et SHA256 vérifiés ; 544 tests Android, 14 MCP, 43 banque et contrôles relais/Workerd/Java verts. Signature, déploiement fusionné du MCP et Site, puis installation et renommage bancaire encore soumis aux accords distincts ; rien n'est modifié en production. Voir [feuille de route](roadmap.md).

## Historique

Les versions, compilations et signatures passées restent dans [GitHub Releases](https://github.com/ManuStrozor/Alfred/releases), [Actions](https://github.com/ManuStrozor/Alfred/actions) et [l’historique Git](https://github.com/ManuStrozor/Alfred/commits/android/alfred-build/). Les anciennes notes consolidées restent accessibles dans [la version antérieure de cette fiche](https://github.com/ManuStrozor/Alfred/blob/63d2d9dfe4ec16205dcfc96b36d78c3508d9cc1f/docs/etat-actuel.md). Après chaque livraison, remplacer l'état courant sans ajouter de chronique.
