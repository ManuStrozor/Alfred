# Alfred — état actuel vérifié

Dernière vérification : **31 décembre 2026**. Cette fiche est l’unique tableau de bord des versions et preuves de livraison ; le reste de la documentation décrit les contrats, pas l’état de CI. Les agents doivent vérifier GitHub avant toute annonce nouvelle.

| Élément | État vérifié |
|---|---|
| Android | **0.15.2**, versionCode **78** ; signé et publié, validation sur le téléphone restante. Services inchangés. |
| Candidat Android | **0.15.3**, versionCode **79**, branche `work/alfred-0153-integrated` ; intégration locale, aucune compilation officielle, signature ni publication. |
| Source binaire exacte | [48d690c9](https://github.com/ManuStrozor/Alfred/commit/48d690c9b0a1c8dfb6ef48afacd192678ea3d838) ; branche cumulative `android/alfred-build`. Des commits documentaires ultérieurs ne changent pas le binaire. |
| CI officielle non signée | [Run 96](https://github.com/ManuStrozor/Alfred/actions/runs/52942081605) : réussite ; release `apk-alfred-0.15.2-96`. SHA256 APK non signée : `fb542864bb24a36e665812fa4c46cbbc9284ef7034b1f28dbb034008c5152142`. |
| Signature protégée et publication | [Run 59](https://github.com/ManuStrozor/Alfred/actions/runs/52943644934) : réussite après approbation. [APK signée](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.15.2-59/Alfred-0.15.2.apk), tag `apk-alfred-signed-0.15.2-59`, SHA256 `797c736cb3c3dbf37ac33b6bdd8adc5c032f29f6b6f9006796cb31897d5242e8`. Certificat du projet vérifié. |
| Worker bancaire | Consolidation **0.15.1**, déployée le 31/12 ; version Cloudflare `68a5bace-05e2-4484-b4bf-9eab9821bcf5`. Lecture des comptes AIS exclusivement. |
| Relais dédié ChatGPT | V2 consolidé **0.15.1**, déployé le 31/12 ; version Cloudflare `e420a47d-aae1-4716-88ab-890f53681bb8`. [Run commun de déploiement des Workers](https://github.com/ManuStrozor/Alfred/actions/runs/52933598071). |
| Site/plugin privé | V6 déployé le 31/12, même projet, URL, accès propriétaire et stockage. Source Site `abe61bc55961e26af9842c8beefbd32b1a7a6993`. |

## Ce qui est livré

- Android local-first : moteur de budget, SQLite, paie-à-paie, poches/provisions virtuelles, comptes bancaires en lecture, opérations BOOK et PDNG vérifiées, analyses et prévisions, widget Donut natif.
- Connecteur ChatGPT v2 : instantané enrichi publié volontairement, lecture du dernier instantané tant que l'association reste valide ; propositions d'actions locales typées, une à la fois, confirmation explicite sur téléphone. Voir [contrat canonique](chatgpt.md).
- Présentation 0.15.2 : paginations par comptes individuels, synthèse du compte de paie par cycle mensuel, panneau Pochettes compact et connexion ChatGPT simplifiée (anciens modes de partage uniquement en compatibilité backend). Moteur des écritures, protocole, Worker, relais et Site inchangés.
- Consolidation 0.15.1 : corrections des rapprochements PDNG et des prévisions, de la paie, de cohérence budgétaire ; mutualisation des projections et accès aux comptes, durcissement des commandes/reçus, confidentialité, gestion des délais et fiabilité du widget. Voir [budget](budget.md), [banques](banques.md), [interface](interface.md), [widget](widget.md), [sécurité](securite.md).

## Preuves et réserves

- **CI 0.15.2 :** 364 tests mobile, 42 banque/adaptateur, 8 relais, 21 Site (435 au total), 4 Python, typage, vecteurs Java et gestes, Workerd réel banque/relais : réussis. Contre-vérification indépendante : 15 tests ciblés sur l'arbre intégré ; cas de frontière de cycle historique/estimé, compte de paie masqué et édition de pochette corrigés. Expo prebuild et contrôle du manifeste/fichiers natifs réussis. Tests exclusivement synthétiques.
- **Mesure synthétique :** 12 comptes, 1200 BOOK, 60 PDNG, 48 pochettes ; résultat profond identique, médiane 3468,8 ms → 34,4 ms pour trois répétitions avant/après sur le même cloud. Cette mesure compare le calcul partagé, pas le rendu Android ni toutes les interactions.
- **Émulateur :** [diagnostic 0.15.1](https://github.com/ManuStrozor/Alfred/actions/runs/52931982382) : l'APK ARM64 est incompatible avec l'émulateur x86_64 utilisé (`SoLoaderDSONotFoundError`, avant démarrage JS). Cela ne valide pas les parcours natifs 0.15.1. Le propriétaire a choisi de tester sur son téléphone.
- **Production :** déploiements des Workers, contrôles anonymes 401 et App Links 200, conservation des configurations ; Site privé v6 publié sans changement d'audience ou de base. Jetons Cloudflare temporaires révoqués ; les deux copies inactives GitHub ont été supprimées et leur absence vérifiée.
- **Téléphone / site :** la version précédente 0.15.0 a été installée et une première classification confirmée avec reçu appliqué. La confirmation ne rafraîchit pas les données lues : republier volontairement pour voir le nouvel état. La 0.15.1 est installée (capture de Paramètres), sans recette exhaustive. Installer la 0.15.2 par-dessus l'existante, puis tester le rendu et les gestes sur téléphone.
- **Banque :** pas de nouvel essai bancaire ni de donnée financière réelle utilisée dans CI ; la disponibilité dépend du consentement et des champs transmis.

## Repères historiques

### 0.15.1

- Source [e7c0fb78](https://github.com/ManuStrozor/Alfred/commit/e7c0fb78d655a43c41347266baf7a5989d4e4d40), code 77 ; [CI 95](https://github.com/ManuStrozor/Alfred/actions/runs/52930284957), [signature 58](https://github.com/ManuStrozor/Alfred/actions/runs/52934611968), [APK](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.15.1-58/Alfred-0.15.1.apk). 420 tests Node, 4 Python, contre-vérification 34 tests ciblés ; typage, prebuild et contrôles natifs réussis.

### 0.15.0

- Source [30a5d73b](https://github.com/ManuStrozor/Alfred/commit/30a5d73b270161052cfd1005aed63c43596f7704), code 76 ; [CI 94](https://github.com/ManuStrozor/Alfred/actions/runs/52859708272), [signature 57](https://github.com/ManuStrozor/Alfred/actions/runs/52867840712), [APK](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.15.0-57/Alfred-0.15.0.apk).
- [Recette hors production](https://github.com/ManuStrozor/Alfred/actions/runs/52862758826) réussie : récupération SQLite avec quatre erreurs injectées, persistance, association fictive, publication chiffrée, refus puis confirmation d'une modification locale, nouvelle publication volontaire.

## Candidat 0.15.3

Lot Android de présentation : chaque réglage d’affichage et palier configurable de rythme/confort a son panneau inférieur ; navigation escamotable au défilement (opt-in), sept icônes de lanceur, transition du donut par niveau. Aucune modification du moteur budgétaire, des données, du Worker bancaire, du relais ou du Site. Contrôles locaux du candidat : installation npm verrouillée ; TypeScript, 384 tests mobile (dont harness Java launcher sur source exacte), 42 banque/adaptateur, 8 relais, 21 Site, 4 Python et Workerd banque/relais réussis, fixtures synthétiques uniquement. Vecteurs DirectCipher et automates PullGesture/SheetGesture JVM réussis. Expo prebuild local : sept alias, un seul actif à l’installation, MainActivity/liens/widget/autorisations inchangés par rapport à 0.15.2, copies natives conformes et versionCode 79. Aucun APK compilé/signé. La validation sur téléphone, notamment alias d’icône/raccourcis, transitions, gestes et accessibilité, reste nécessaire.

## Suite

Valider la 0.15.2 sur téléphone et le candidat 0.15.3 avant compilation/signature officielle. Nettoyer les branches obsolètes après vérification des références conservées et accord du propriétaire. Les nouvelles fonctionnalités de la [feuille de route](roadmap.md) restent hors périmètre. La présente fiche est un état documenté, pas une preuve d’absence de bug.
