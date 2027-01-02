# Alfred — état actuel

Dernière vérification : **2 janvier 2027**. Cette fiche décrit uniquement la production vérifiée et les validations encore ouvertes. Les fonctionnalités sont documentées dans les [fiches métier](../index.md), les demandes à venir dans la [feuille de route](roadmap.md).

## Production

- **Android 0.16.7** (code 93), [APK signée](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.16.7-74/Alfred-0.16.7.apk) installée par le propriétaire. [Source exacte](https://github.com/ManuStrozor/Alfred/commit/bb48973b1bda127bf2cf9725e78d94e77d703613), [build 112](https://github.com/ManuStrozor/Alfred/actions/runs/53235343644), [signature 74](https://github.com/ManuStrozor/Alfred/actions/runs/53285672483) réussis ; provenance, certificat et intégrité vérifiés.
- **Banque** : Worker `alfred` 0.15.1, AIS en lecture seule.
- **ChatGPT** : MCP `alfred-mcp` 0.16.7 déployé via [Cloudflare Builds](https://dash.cloudflare.com/db637529d70686fd4b85510d24eeb51c/workers/services/view/alfred-mcp/production/builds/42d1a466-d591-4bdb-83e7-8d742da7bb0c) ; classe SQLite `EncryptedRelay` transférée avec identité de namespace inchangée. L’ancien Worker `alfred-mcp-relay` a été retiré après validation réelle de la 0.16.7 ; le stockage reste détenu par `alfred-mcp`, même identité, lecture vérifiée après retrait. [Site privé Alfred](https://alfred.levelstrawberry4.chatgpt.site), version 6, même identité de plugin, accès propriétaire seul ; réauthentification achevée ; lecture autorisée, propositions non accordées. Voir le [contrat](chatgpt.md) et les [instantanés](instantanes.md).
- **Livraison MCP** : dépôt public unique, branche `production/alfred-mcp`, dossier `chatgpt-mcp`, intégration native GitHub–Cloudflare, sans builds d’aperçu. Toute mise à jour de la branche production requiert le Go explicite du propriétaire. Jeton temporaire révoqué.

## Vérifié et à confirmer

- Tests 0.16.6 : 532 tests mobiles, typage, gestes JVM et 12 tests de compatibilité MCP ; [CI MCP](https://github.com/ManuStrozor/Alfred/actions/runs/53225050059) réussie. Sur téléphone, installation, rapprochement rétroactif et cohérence du disponible et du rythme confirmés.
- Restent à confirmer sur téléphone : transitions avec/sans ombres, gestes de réorganisation et fermeture, première notification réelle d’échéance. Les tests synthétiques ne démontrent pas le rendu physique.
- Échéanciers MCP reportés ; ne pas publier ni signer le candidat complet abandonné (build 110).
- **Android 0.16.7**, code 93 : [APK signée](https://github.com/ManuStrozor/Alfred/releases/tag/apk-alfred-signed-0.16.7-74), [source](https://github.com/ManuStrozor/Alfred/commit/bb48973b1bda127bf2cf9725e78d94e77d703613), [build 112](https://github.com/ManuStrozor/Alfred/actions/runs/53235343644), [signature 74](https://github.com/ManuStrozor/Alfred/actions/runs/53285672483) et [CI MCP](https://github.com/ManuStrozor/Alfred/actions/runs/53235343634) réussis. 544 tests Android, 14 MCP, 43 banque et contrôles relais/Workerd/Java verts. Instantané enrichi publié et lu pour les deux comptes ; retrait du relais vérifié. Renommage bancaire autorisé, en attente d’ajout du callback Enable Banking et recette réelle. Voir [feuille de route](roadmap.md).

## Historique

Les versions, compilations et signatures passées restent dans [GitHub Releases](https://github.com/ManuStrozor/Alfred/releases), [Actions](https://github.com/ManuStrozor/Alfred/actions) et [l’historique Git](https://github.com/ManuStrozor/Alfred/commits/android/alfred-build/). Les anciennes notes consolidées restent accessibles dans [la version antérieure de cette fiche](https://github.com/ManuStrozor/Alfred/blob/63d2d9dfe4ec16205dcfc96b36d78c3508d9cc1f/docs/etat-actuel.md). Après chaque livraison, remplacer l'état courant sans ajouter de chronique.
