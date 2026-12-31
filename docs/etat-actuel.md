# Alfred — état actuel vérifié

Dernière vérification : **31 décembre 2026**. Cette fiche est l’unique tableau de bord des versions et preuves de livraison ; le reste de la documentation décrit les contrats, pas l’état de CI. Les agents doivent vérifier GitHub avant toute annonce nouvelle.

| Élément | État vérifié |
|---|---|
| Android | **0.15.3**, versionCode **79** ; signé et publié, validation sur le téléphone restante. Services inchangés. |
| Source binaire exacte | [d77a709f](https://github.com/ManuStrozor/Alfred/commit/d77a709f9d6f6ff95c7d3664cdc81bad0ee25819) ; branche cumulative `android/alfred-build`. Des commits documentaires ultérieurs ne changent pas le binaire. |
| CI officielle non signée | [Run 97](https://github.com/ManuStrozor/Alfred/actions/runs/52947141570) : réussite ; release `apk-alfred-0.15.3-97`. SHA256 APK non signée : `13161785fc5fdb37efc378e7542f12ee62211500098052a1a8664073381d8be5`. |
| Signature protégée et publication | [Run 60](https://github.com/ManuStrozor/Alfred/actions/runs/52950737678) : réussite après approbation. [APK signée](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.15.3-60/Alfred-0.15.3.apk), tag `apk-alfred-signed-0.15.3-60`, SHA256 `8b974e1b2b1376e1deb8e793feb7e153498709592ff3c76e59d2db0fbdf7af34`. Certificat du projet vérifié. |
| Worker bancaire | Consolidation **0.15.1**, déployée le 31/12 ; version Cloudflare `68a5bace-05e2-4484-b4bf-9eab9821bcf5`. Lecture des comptes AIS exclusivement. |
| Relais dédié ChatGPT | V2 consolidé **0.15.1**, déployé le 31/12 ; version Cloudflare `e420a47d-aae1-4716-88ab-890f53681bb8`. [Run commun de déploiement des Workers](https://github.com/ManuStrozor/Alfred/actions/runs/52933598071). |
| Site/plugin privé | V6 déployé le 31/12, même projet, URL, accès propriétaire et stockage. Source Site `abe61bc55961e26af9842c8beefbd32b1a7a6993`. |

## Candidat Android 0.15.4 (non signé)

Version 0.15.4, code 80, branche candidate isolée : engagements datés facultatifs, clavier/panneaux, accès aux connexions bancaires, avertissement d'animations système et harmonisation du boulier. Migration additive SQLite v13. Aucun changement Worker, relais ou Site ; pas de déploiement, CI officielle ou signature à cette étape. Validation locale synthétique : 410 tests mobile (dont migration, contrats/réserves et JVM IME), 42 banque/adaptateur, 8 relais, 21 Site (481 Node au total), 4 Python, typage TypeScript, 3 Workerd et 3 vecteurs Java natifs. Expo prebuild réussi ; le manifeste Android est identique à celui de 0.15.3 (autorisations, liens, widget, aliases) et les sources natives générées conformes. Pas de compilation SDK Android ni essai sur téléphone : clavier/gestes sur appareil, rendu et consentements réels restent à valider. Revue indépendante avant livraison.

## Ce qui est livré

- Android local-first : moteur de budget, SQLite, paie-à-paie, poches/provisions virtuelles, comptes bancaires en lecture, opérations BOOK et PDNG vérifiées, analyses et prévisions, widget Donut natif.
- Connecteur ChatGPT v2 : instantané enrichi publié volontairement, lecture du dernier instantané tant que l'association reste valide ; propositions d'actions locales typées, une à la fois, confirmation explicite sur téléphone. Voir [contrat canonique](chatgpt.md).
- Présentation 0.15.3 : sept icônes de lanceur, transition animée entre niveaux du donut, barre de navigation escamotable au défilement (opt-in), panneau dédié par réglage d'affichage et palier configurable de rythme/confort. Aucun changement de moteur, données ou services.
- Présentation 0.15.2 : paginations par comptes individuels, synthèse du compte de paie par cycle mensuel, panneau Pochettes compact et connexion ChatGPT simplifiée (anciens modes de partage uniquement en compatibilité backend). Moteur des écritures, protocole, Worker, relais et Site inchangés.
- Consolidation 0.15.1 : corrections des rapprochements PDNG et des prévisions, de la paie, de cohérence budgétaire ; mutualisation des projections et accès aux comptes, durcissement des commandes/reçus, confidentialité, gestion des délais et fiabilité du widget. Voir [budget](budget.md), [banques](banques.md), [interface](interface.md), [widget](widget.md), [sécurité](securite.md).

## Preuves et réserves

- **CI 0.15.3 :** 384 tests mobile, 42 banque/adaptateur, 8 relais, 21 Site (455 au total), 4 Python, typage, vecteurs Java et gestes, Workerd réel banque/relais : réussis. Harness Java launcher réussi par l'intégrateur ; contre-vérification indépendante 19 tests ciblés exécutables, 40 blobs conformes. Expo prebuild et comparaison manifeste : sept alias, un seul actif à l'installation, MainActivity/liens/widget/autorisations inchangés. Tests exclusivement synthétiques.
- **Mesure synthétique :** 12 comptes, 1200 BOOK, 60 PDNG, 48 pochettes ; résultat profond identique, médiane 3468,8 ms → 34,4 ms pour trois répétitions avant/après sur le même cloud. Cette mesure compare le calcul partagé, pas le rendu Android ni toutes les interactions.
- **Émulateur :** [diagnostic 0.15.1](https://github.com/ManuStrozor/Alfred/actions/runs/52931982382) : l'APK ARM64 est incompatible avec l'émulateur x86_64 utilisé (`SoLoaderDSONotFoundError`, avant démarrage JS). Cela ne valide pas les parcours natifs 0.15.1. Le propriétaire a choisi de tester sur son téléphone.
- **Production :** déploiements des Workers, contrôles anonymes 401 et App Links 200, conservation des configurations ; Site privé v6 publié sans changement d'audience ou de base. Jetons Cloudflare temporaires révoqués ; les deux copies inactives GitHub ont été supprimées et leur absence vérifiée.
- **Téléphone / site :** la version précédente 0.15.0 a été installée et une première classification confirmée avec reçu appliqué. La confirmation ne rafraîchit pas les données lues : republier volontairement pour voir le nouvel état. La 0.15.1 est installée (capture de Paramètres), sans recette exhaustive. Installer la 0.15.3 par-dessus l'existante, puis tester le rendu, gestes, accessibilité et changement d'icône. Selon le lanceur Android, une ancienne icône ou un raccourci peut nécessiter un rafraîchissement ou recréation.
- **Banque :** pas de nouvel essai bancaire ni de donnée financière réelle utilisée dans CI ; la disponibilité dépend du consentement et des champs transmis.

## Repères historiques

### 0.15.2

- Source [48d690c9](https://github.com/ManuStrozor/Alfred/commit/48d690c9b0a1c8dfb6ef48afacd192678ea3d838), code 78 ; [CI 96](https://github.com/ManuStrozor/Alfred/actions/runs/52942081605), [signature 59](https://github.com/ManuStrozor/Alfred/actions/runs/52943644934), [APK](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.15.2-59/Alfred-0.15.2.apk). 435 tests Node, 4 Python, contre-vérification 15 tests ciblés, typage et prebuild réussis.

### 0.15.1

- Source [e7c0fb78](https://github.com/ManuStrozor/Alfred/commit/e7c0fb78d655a43c41347266baf7a5989d4e4d40), code 77 ; [CI 95](https://github.com/ManuStrozor/Alfred/actions/runs/52930284957), [signature 58](https://github.com/ManuStrozor/Alfred/actions/runs/52934611968), [APK](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.15.1-58/Alfred-0.15.1.apk). 420 tests Node, 4 Python, contre-vérification 34 tests ciblés ; typage, prebuild et contrôles natifs réussis.

### 0.15.0

- Source [30a5d73b](https://github.com/ManuStrozor/Alfred/commit/30a5d73b270161052cfd1005aed63c43596f7704), code 76 ; [CI 94](https://github.com/ManuStrozor/Alfred/actions/runs/52859708272), [signature 57](https://github.com/ManuStrozor/Alfred/actions/runs/52867840712), [APK](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.15.0-57/Alfred-0.15.0.apk).
- [Recette hors production](https://github.com/ManuStrozor/Alfred/actions/runs/52862758826) réussie : récupération SQLite avec quatre erreurs injectées, persistance, association fictive, publication chiffrée, refus puis confirmation d'une modification locale, nouvelle publication volontaire.

## Suite

Valider la 0.15.3 sur téléphone. L'évolution des pochettes par échéances et tarifs programmés est à cadrer pour la 0.15.4, sans développement lancé. Nettoyer les branches obsolètes après vérification des références conservées et accord du propriétaire. Les nouvelles fonctionnalités de la [feuille de route](roadmap.md) restent hors périmètre. La présente fiche est un état documenté, pas une preuve d’absence de bug.
