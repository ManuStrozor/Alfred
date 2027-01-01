# Alfred — état actuel vérifié

Dernière vérification : **1er janvier 2027, 02:07 (Paris)**. Cette fiche est l’unique tableau de bord des versions et preuves de livraison ; le reste de la documentation décrit les contrats, pas l’état de CI. Les agents doivent vérifier GitHub avant toute annonce nouvelle.

| Élément | État vérifié |
|---|---|
| Android | **0.16.0**, versionCode **86** ; signée, publiée et livrée à Manu le 01/01. Essai sur téléphone attendu ; nouveau MCP de test mis à niveau ; inscription du téléphone confirmée, autorisation ChatGPT en attente. |
| Source binaire exacte | [dc10d3fa](https://github.com/ManuStrozor/Alfred/commit/dc10d3fa56dd7b4524c770153d3e473501577589) ; branche cumulative `android/alfred-build`. Les commits documentaires ultérieurs ne changent pas le binaire. |
| CI officielle non signée | [Run 104](https://github.com/ManuStrozor/Alfred/actions/runs/53038462267) : réussite ; release `apk-alfred-0.16.0-104`. SHA256 APK non signée : `d426701208ca1bc3c2421f75504ccdaf742f336816984d3f46c0b88373642ea0`. |
| Signature protégée et publication | [Run 67](https://github.com/ManuStrozor/Alfred/actions/runs/53044764349) : réussite. [APK signée](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.16.0-67/Alfred-0.16.0.apk), tag `apk-alfred-signed-0.16.0-67`, 25 879 020 octets, SHA256 `a9f63b95bc674bbf679c683341b76a80f93acaa3dc25724259bb06c933a4d210`. Certificat `3b32a7dbefe23a9b643cf9f5f57dda8cd1d1841b5e9aeb1664fd1b96b60175f2` vérifié. |
| Worker bancaire | Consolidation **0.15.1**, déployée le 31/12 ; version Cloudflare `68a5bace-05e2-4484-b4bf-9eab9821bcf5`. Lecture des comptes AIS exclusivement. |
| Relais dédié ChatGPT | V2 consolidé **0.15.1**, déployé le 31/12 ; version Cloudflare `e420a47d-aae1-4716-88ab-890f53681bb8`. [Run commun de déploiement des Workers](https://github.com/ManuStrozor/Alfred/actions/runs/52933598071). |
| Site/plugin privé | V6 déployé le 31/12, même projet, URL, accès propriétaire et stockage. Source Site `abe61bc55961e26af9842c8beefbd32b1a7a6993`. Nom Alfred et description [sur la fiche ChatGPT](https://chatgpt.com/plugins/plugin_asdk_app_sites_22f97e4ce9008191b46dc4be198c74e9) vérifiés le 31/12 : « Assistant budgétaire personnel. Analyse les instantanés Alfred et propose des modifications à valider dans l’application, sans écriture bancaire. » Aucun champ d’édition du logo disponible dans cette interface ; pas de recréation, URL/association et services inchangés. |

## Alfred 0.16.0 — signée et publiée

Développement autorisé le 31/12 à 21:41 (Paris) : **version 0.16.0, code 86**. Authentification propriétaire via Alfred, sans Google, inscription à code fort unique dont seule l’empreinte est communiquée à l’administrateur, puis consentement OAuth explicite sur le téléphone. Paramètres de partage persistants par service, portée et dates effectives, masquage expliqué, actualisation automatique optionnelle au premier plan sur périmètre explicitement approuvé, sans écrasement d’une proposition active. Révocation des droits indépendamment d’un reçu en attente ou d’un coffre d’association illisible ; audit local conservé si résultat incertain. L’ancien Site et son association restent disponibles, non modifiés en production. Voir [contrat](chatgpt.md), [MCP](../chatgpt-mcp/README.md).

Navigation : transition native 350 ms après disposition de la destination et de ses carrousels ; flou local sous les titres seulement lors du recouvrement par le contenu, repli translucide selon Android/accessibilité. Voir [interface](interface.md). Validation intégrée synthétique : **469 tests mobile, 42 banque/adaptateur, 8 relais, 22 Site, 2 MCP (543 Node)**, 6 Python, 3 Workerd (runtime local 2026-12-17 pour banque/relais, CI officielle épinglée à vérifier), 4 vecteurs JVM source, TypeScript et Expo prebuild (code 86, native DirectTransport/AlfredDirectPackage générés identiques). Revue croisée de sécurité et correction du défaut empêchant la révocation avec reçu non confirmé. ZIP privé reproductible, SHA256 `14ba0778ac7b9988f53cb0e867843a8a6f799f607d16c35033b76dfd6e57237e`. Compilation Android officielle [run 104](https://github.com/ManuStrozor/Alfred/actions/runs/53038462267) réussie et release non signée [apk-alfred-0.16.0-104](https://github.com/ManuStrozor/Alfred/releases/tag/apk-alfred-0.16.0-104), code 86, source exacte `dc10d3fa56dd7b4524c770153d3e473501577589`, 25 815 309 octets, SHA256 `d426701208ca1bc3c2421f75504ccdaf742f336816984d3f46c0b88373642ea0` vérifié dans logs et métadonnées GitHub ; [CI MCP](https://github.com/ManuStrozor/Alfred/actions/runs/53038462158) réussie. Signature autorisée par Manu 31/12 à 22:57 puis approuvée le 01/01 ; [run protégé 67](https://github.com/ManuStrozor/Alfred/actions/runs/53044764349) et publication réussis à 01:16. Provenance, certificat et SHA256 de l’APK signée vérifiés ; lien transmis à Manu. Flou natif / fluidité sur téléphone et recette réelle OAuth ChatGPT Web/Android/Dot restent à vérifier.

### Services de test (0.16.0 déployés, téléphone inscrit, plugin créé)

Les services Cloudflare `alfred-mcp` et `alfred-mcp-relay`, D1/KV dédiées UE et DO sont provisionnés depuis le [run 53005920950](https://github.com/ManuStrozor/Alfred/actions/runs/53005920950), source `7c98f1740a14362d4c02ac5cf69b0dfa5532964a`. Mise à niveau 0.16.0 autorisée et **réussie le 01/01 à 01:55:22 Paris**, [run 53065195686](https://github.com/ManuStrozor/Alfred/actions/runs/53065195686), job `164319687912`, demande `257e262a2a1bb56baaa04f3256617c69b48ddbd5`, recette `83ac39e1d3cb73156e3202758675747fdce479eb`, arbre `dc8f80a6e221817b84006d8e3297ae84b10d8a88`, source application `dc10d3fa56dd7b4524c770153d3e473501577589`. Précontrôle réel, dry-runs, migration additive D1 0002 et contrôles après déploiement validés ; tables applicatives vides, D1/KV/DO, noms des secrets et liaisons inchangés, journalisation désactivée.

| Service | Version avant | Version après |
|---|---|---|
| alfred-mcp-relay | `51f91526-05ba-4547-9598-183903b98205` | `7279ad73-b956-4c01-be24-fdf2c2ed769c` |
| alfred-mcp | `166a000d-0fb4-4598-9a99-846e49f6ba2f` | `c8343f67-5cac-4a55-ab90-c8620365668a` |
| alfred (bancaire) | `68a5bace-05e2-4484-b4bf-9eab9821bcf5` | inchangée |
| alfred-chatgpt-relay (historique) | `e420a47d-aae1-4716-88ab-890f53681bb8` | inchangée |

Sondes anonymes de fin de mise à niveau : relais 401 et MCP 503 avant configuration d’identité. Le 01/01 à 02:02–02:04 (Paris), Manu a autorisé l’inscription par appareil : les seules variables ajoutées au Worker de test `alfred-mcp` sont l’empreinte fournie (secret chiffré, valeur non consignée), son expiration 02:29:21 Paris et l’URI OAuth stable `https://chatgpt.com/connector_platform_oauth_redirect`. Les deux secrets préexistants et les liaisons sont préservés. Métadonnées OAuth et ressource vérifiées : issuer identique, RFC 9207 annoncé, PKCE S256, DCR, ressource canonique. À 02:04, la capture fournie par Manu confirme « Téléphone propriétaire enregistré », sans connexion ChatGPT. Création du [nouveau plugin privé Alfred](https://chatgpt.com/plugins/plugins_6b36fc4684fc8191acf70f0b7a098f3a) autorisée et réussie à 02:07 : package `alfred-mcp` v0.1.0, visibilité PRIVATE, scope USER, release `splugrel_6b36fc47e5b48191abf431e8e77a7c01`. Archive reconstruite et vérifiée identique au SHA256 ci-dessus ; manifeste sauvegardé, vraie icône Android et configuration OAuth DCR vérifiés. Installation et autorisation OAuth attendues ; aucune publication ni association réelle, ancien plugin inchangé. Jeton temporaire révoqué à 01:56 (absence vérifiée), secrets GitHub inertes conservés pour nettoyage ultérieur à la demande de Manu.

**Historique des contrôles de reprise (aucune écriture avant le run réussi) :**
- [Run 53039846464](https://github.com/ManuStrozor/Alfred/actions/runs/53039846464) : après renouvellement du jeton et retrait manuel par Manu du secret obsolète, échec avant mutation le 01/01 à 01:27, contrôle runtime/observabilité de l’API dépréciée.
- [Run 53064052062](https://github.com/ManuStrozor/Alfred/actions/runs/53064052062) : nouvelle vérification de version active et observabilité via API Worker ; logs/traces/logpush off, destinations vides, clé `issues` omise. Contrôle bloqué à 01:44 avant mutation. [Documentation Cloudflare](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) : Issues désactivé par défaut.
- [Recette finale](https://github.com/ManuStrozor/Alfred/blob/prep/alfred-mcp-upgrade-issues-0160/chatgpt-mcp/upgrade/README.md) : seule omission complète de la clé Issues acceptée lorsque les quatre autres booléens sont explicitement off et destinations vides ; refus des représentations ambiguës ou contradictoires. 21 tests synthétiques et deux dry-run exacts Wrangler 4.177.0 réussis. Configurations temporaires imposent désactivation explicite logs/traces/issues/logpush. Les environnements protégés conservent le réviseur unique propriétaire, contournement administrateur interdit et branche exacte. Tous les jetons temporaires des précédentes tentatives sont révoqués. Ne relancer aucun run terminal.

Prochaine étape : installer le nouveau plugin, valider l’autorisation OAuth depuis le téléphone, puis recette sur données fictives avant bascule personnelle, sur autorisations distinctes. [Procédure de mise à niveau](../chatgpt-mcp/UPGRADE-STAGING.md). Aucune signature, mise à niveau ou publication personnelle autorisée par le seul Go de développement.

## Android 0.15.9

Version 0.15.9, code 85 : barre supérieure commune fixe transparente, titre centré, boutons Menu/Retour ronds adaptés au thème et à la hiérarchie. Onglets uniquement sur Budget/Pochettes/Analyse. Retour commun Android et bouton, Menu sans boucle et conservation du compte d’origine. Transition native du contenu entrant (220 ms, 16 dp, opacité), respect des mouvements réduits système et Alfred, sans conserver deux écrans montés. Le clavier masque uniquement la barre supérieure, sans changement de géométrie du scroll ; les panneaux, les insets, la lecture bancaire, la pagination et les ombres 0.15.8 demeurent inchangés. Aucun changement de données, schéma ou service. Validation synthétique : 446 tests mobile, 42 banque/adaptateur, 8 relais, 21 Site (517 Node), 4 Python, typage TypeScript, 3 Workerd (version épinglée), 3 vecteurs JVM source et prébuild Android réussi (code 85, manifeste/Activity/Application identiques à 0.15.8). Revue indépendante 19 tests ciblés et typage réussis ; [navigation](../mobile/tests/navigation-0157.test.mjs) et [mouvements](../mobile/tests/navigation-0159-motion.test.mjs). Compilation officielle et signature réussies ; Manu a utilisé la 0.15.9 et demandé une transition moins rapide et un fond flouté pour la lisibilité du titre (candidat 0.16.0).

## Android 0.15.8

Version 0.15.8, code 84 : correctif de présentation exclusivement. Bouton Menu rond et foncé flottant au-dessus du défilement, aucun header réservé sur Budget ; les titres des autres pages principales restent lisibles et défilent. Ombre de navigation couvrant toute la largeur jusqu’au bas de l’écran, composée avec le fond système Android semi-opaque indépendant et opaque sous les contrôles système lorsque la barre est visible. Le clavier, le panneau inférieur, les insets de sécurité, le retour Android et le masquage au défilement conservent leurs contrats. Aucun changement de données, schéma, Worker, relais, Site ou protocole MCP. Voir [interface](interface.md) et [régressions de navigation](../mobile/tests/navigation-0157.test.mjs). Validation synthétique : 443 tests mobile, 42 banque/adaptateur, 8 relais, 21 Site (514 Node), 4 Python, typage TypeScript, 3 Workerd (version épinglée) et 3 vecteurs Java natifs en mode source JVM. Tests de composition du dégradé sur fond contrasté mobile, clair/sombre et deux insets. Prébuild Expo réussi ; code 84, manifeste/Activity/Application identiques à 0.15.7. Revue indépendante : 24/24 tests ciblés, 413/413 blobs identiques à l’arbre validé (13 fichiers modifiés). Compilation officielle et signature réussies. Manu a installé et testé les ombres sur téléphone dans les deux thèmes ; retour favorable, demande de bouton adaptatif pour 0.15.9.

## Android 0.15.7

Version 0.15.7, code 83 : trois onglets Budget, Pochettes et Analyse et nouvelles icônes vectorielles ; accès Menu en haut à droite des pages principales, provenance de retour conservée ; ombre progressive de la barre flottante et fond dégradé derrière la navigation Android, sans intercepter les gestes ni masquer le clavier ; calendrier Échéances inclusif des prévisions datées avec entrées/sorties distinctes et édition contextuelle. Aucun changement de données, schéma, Worker, relais, Site ou protocole MCP. Voir [interface](interface.md), [régressions de navigation](../mobile/tests/navigation-0157.test.mjs) et [calendrier](../mobile/tests/calendar-0156.test.mjs). Validation locale synthétique : 442 tests mobile, 42 banque/adaptateur, 8 relais, 21 Site (513 Node au total), 4 Python, typage TypeScript, 3 Workerd et 3 vecteurs Java natifs en mode source JVM. Expo prebuild réussi ; versionCode 83 et manifeste/Activity identiques à 0.15.6. Revue indépendante : 74 tests ciblés réussis et 22 blobs identiques à l’arbre validé. Compilation officielle et signature réussies ; validation téléphone attendue.

## Android 0.15.6

Version 0.15.6, code 82 : calendrier des échéances configurées dans Analyse et prévisionnel indépendant par cycle (disponible courant réel ; cycles suivants sans report de disponibilités). Le calcul cumulatif de trésorerie existant reste disponible pour ses autres usages. Aucun changement de schéma, Worker, relais, Site ou protocole MCP. Validation locale synthétique : 433 tests mobile, 42 banque/adaptateur, 8 relais, 21 Site (504 Node au total), 4 Python, typage TypeScript, 3 Workerd et 3 vecteurs Java natifs. Expo prebuild réussi, versionCode 82 et manifeste identique à 0.15.5 ; sources natives générées conformes. Revue indépendante : 63 tests ciblés réussis et 26 blobs identiques à l’arbre validé. Compilation officielle et signature réussies ; essai téléphone attendu.

## Android 0.15.5

Version 0.15.5, code 81 ; correction de la référence de rythme sur les comptes secondaires et panneau Jour/Semaine allégé (nom, confort, choix de rythme, avertissements utiles). Le compte de paie conserve sa logique ; engagements 0.15.4, protocole MCP et services inchangés. Validation locale synthétique : 418 tests mobile, 42 banque/adaptateur, 8 relais, 21 Site (489 Node au total), 4 Python, typage TypeScript, 3 Workerd et 3 vecteurs Java natifs. Expo prebuild réussi ; manifeste identique à 0.15.4, code 81. Revue indépendante : 8 tests ciblés réussis et 15 blobs identiques à l’arbre validé. Compilation officielle et signature réussies ; essai sur téléphone confirmé par Manu le 31/12.

## Ce qui est livré

- Android local-first : moteur de budget, SQLite, paie-à-paie, poches/provisions virtuelles, comptes bancaires en lecture, opérations BOOK et PDNG vérifiées, analyses et prévisions, widget Donut natif.
- Connecteur ChatGPT v2 : instantané enrichi publié volontairement, lecture du dernier instantané tant que l'association reste valide ; propositions d'actions locales typées, une à la fois, confirmation explicite sur téléphone. Voir [contrat canonique](chatgpt.md).
- Engagements 0.15.4 : dates et cadences facultatives, tarifs programmés multiples, date de fin, réserves et prévisionnel, historique préservé ; migration additive SQLite v13. Clavier/panneaux, simplification des connexions bancaires, avertissement d'animations système, boulier harmonisé. Aucun changement Worker, relais ou Site.
- Présentation 0.15.3 : sept icônes de lanceur, transition animée entre niveaux du donut, barre de navigation escamotable au défilement (opt-in), panneau dédié par réglage d'affichage et palier configurable de rythme/confort. Aucun changement de moteur, données ou services.
- Présentation 0.15.2 : paginations par comptes individuels, synthèse du compte de paie par cycle mensuel, panneau Pochettes compact et connexion ChatGPT simplifiée (anciens modes de partage uniquement en compatibilité backend). Moteur des écritures, protocole, Worker, relais et Site inchangés.
- Consolidation 0.15.1 : corrections des rapprochements PDNG et des prévisions, de la paie, de cohérence budgétaire ; mutualisation des projections et accès aux comptes, durcissement des commandes/reçus, confidentialité, gestion des délais et fiabilité du widget. Voir [budget](budget.md), [banques](banques.md), [interface](interface.md), [widget](widget.md), [sécurité](securite.md).

## Preuves et réserves

- **CI 0.15.4 :** 410 tests mobile (dont migration, contrats/réserves et JVM IME), 42 banque/adaptateur, 8 relais, 21 Site (481 Node au total), 4 Python, typage TypeScript, 3 Workerd et 3 vecteurs Java natifs. Contre-vérification indépendante : 36 tests ciblés JS exécutés, 57 blobs conformes. Harness Java IME validé par l'intégrateur ; Expo prebuild et comparaison manifeste identique à 0.15.3 (autorisations, liens, widget, aliases). Tests exclusivement synthétiques.
- **Mesure synthétique :** 12 comptes, 1200 BOOK, 60 PDNG, 48 pochettes ; résultat profond identique, médiane 3468,8 ms → 34,4 ms pour trois répétitions avant/après sur le même cloud. Cette mesure compare le calcul partagé, pas le rendu Android ni toutes les interactions.
- **Émulateur :** [diagnostic 0.15.1](https://github.com/ManuStrozor/Alfred/actions/runs/52931982382) : l'APK ARM64 est incompatible avec l'émulateur x86_64 utilisé (`SoLoaderDSONotFoundError`, avant démarrage JS). Cela ne valide pas les parcours natifs 0.15.1. Le propriétaire a choisi de tester sur son téléphone.
- **Production :** déploiements des Workers, contrôles anonymes 401 et App Links 200, conservation des configurations ; Site privé v6 publié sans changement d'audience ou de base. Jetons Cloudflare temporaires révoqués ; les deux copies inactives GitHub ont été supprimées et leur absence vérifiée.
- **Téléphone / site :** la version précédente 0.15.0 a été installée et une première classification confirmée avec reçu appliqué. La confirmation ne rafraîchit pas les données lues : republier volontairement pour voir le nouvel état. La 0.15.1 est installée (capture de Paramètres), sans recette exhaustive. Le propriétaire a validé le fonctionnement de l'animation 0.15.3 après désactivation de la réduction des animations Android. Le propriétaire a validé la 0.15.4. Cette validation ne constitue pas une recette exhaustive de tous les cas de migration, engagements, claviers et accessibilité. Selon le lanceur Android, une ancienne icône ou un raccourci peut nécessiter un rafraîchissement ou recréation.
- **Banque :** pas de nouvel essai bancaire ni de donnée financière réelle utilisée dans CI ; la disponibilité dépend du consentement et des champs transmis.

## Repères historiques

### 0.15.8

- Source [9087aedb](https://github.com/ManuStrozor/Alfred/commit/9087aedb514820b78b756d38960518166c32619e), code 84 ; [CI 102](https://github.com/ManuStrozor/Alfred/actions/runs/52995637870), [signature 65](https://github.com/ManuStrozor/Alfred/actions/runs/52996629213), [APK](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.15.8-65/Alfred-0.15.8.apk). Ombres jugées satisfaisantes sur téléphone.

### 0.15.7

- Source [d9bec6d](https://github.com/ManuStrozor/Alfred/commit/d9bec6d8726653cc890189bfc45a87374cbbc5fb), code 83 ; [CI 101](https://github.com/ManuStrozor/Alfred/actions/runs/52991290625), [signature 64](https://github.com/ManuStrozor/Alfred/actions/runs/52992250040), [APK](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.15.7-64/Alfred-0.15.7.apk). Retours sur la navigation intégrés en 0.15.8.

### 0.15.6

- Source [3aa6ed8d](https://github.com/ManuStrozor/Alfred/commit/3aa6ed8db669365e0f482bce26438ce7820bc164), code 82 ; [CI 100](https://github.com/ManuStrozor/Alfred/actions/runs/52979609682), [signature 63](https://github.com/ManuStrozor/Alfred/actions/runs/52980394419), [APK](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.15.6-63/Alfred-0.15.6.apk). Utilisation signalée, validation exhaustive non confirmée.

### 0.15.5

- Source [cc68510a](https://github.com/ManuStrozor/Alfred/commit/cc68510a487bc5e068ac8d78232c576b67bfc1d0), code 81 ; [CI 99](https://github.com/ManuStrozor/Alfred/actions/runs/52964368326), [signature 62](https://github.com/ManuStrozor/Alfred/actions/runs/52965328489), [APK](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.15.5-62/Alfred-0.15.5.apk). Version validée par Manu.

### 0.15.4

- Source [6b5fa639](https://github.com/ManuStrozor/Alfred/commit/6b5fa6395b4ee6151a89f5b02f8b3fab8a000b49), code 80 ; [CI 98](https://github.com/ManuStrozor/Alfred/actions/runs/52959495052), [signature 61](https://github.com/ManuStrozor/Alfred/actions/runs/52960158594), [APK](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.15.4-61/Alfred-0.15.4.apk). Version validée par Manu.

### 0.15.3

- Source [d77a709f](https://github.com/ManuStrozor/Alfred/commit/d77a709f9d6f6ff95c7d3664cdc81bad0ee25819), code 79 ; [CI 97](https://github.com/ManuStrozor/Alfred/actions/runs/52947141570), [signature 60](https://github.com/ManuStrozor/Alfred/actions/runs/52950737678), [APK](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.15.3-60/Alfred-0.15.3.apk). 455 tests Node, 4 Python, contrôles Workerd, Java et Expo prebuild, contre-vérification 19 exécutables.

### 0.15.2

- Source [48d690c9](https://github.com/ManuStrozor/Alfred/commit/48d690c9b0a1c8dfb6ef48afacd192678ea3d838), code 78 ; [CI 96](https://github.com/ManuStrozor/Alfred/actions/runs/52942081605), [signature 59](https://github.com/ManuStrozor/Alfred/actions/runs/52943644934), [APK](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.15.2-59/Alfred-0.15.2.apk). 435 tests Node, 4 Python, contre-vérification 15 tests ciblés, typage et prebuild réussis.

### 0.15.1

- Source [e7c0fb78](https://github.com/ManuStrozor/Alfred/commit/e7c0fb78d655a43c41347266baf7a5989d4e4d40), code 77 ; [CI 95](https://github.com/ManuStrozor/Alfred/actions/runs/52930284957), [signature 58](https://github.com/ManuStrozor/Alfred/actions/runs/52934611968), [APK](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.15.1-58/Alfred-0.15.1.apk). 420 tests Node, 4 Python, contre-vérification 34 tests ciblés ; typage, prebuild et contrôles natifs réussis.

### 0.15.0

- Source [30a5d73b](https://github.com/ManuStrozor/Alfred/commit/30a5d73b270161052cfd1005aed63c43596f7704), code 76 ; [CI 94](https://github.com/ManuStrozor/Alfred/actions/runs/52859708272), [signature 57](https://github.com/ManuStrozor/Alfred/actions/runs/52867840712), [APK](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.15.0-57/Alfred-0.15.0.apk).
- [Recette hors production](https://github.com/ManuStrozor/Alfred/actions/runs/52862758826) réussie : récupération SQLite avec quatre erreurs injectées, persistance, association fictive, publication chiffrée, refus puis confirmation d'une modification locale, nouvelle publication volontaire.

## Suite

Tester sur téléphone le binaire signé 0.16.0 (fluidité et flou) ; préparer l’inscription via Alfred et l'appairage du MCP de test, puis valider OAuth et la recette fictive dans ChatGPT sur autorisations distinctes. Les automatismes version 0.16.0 sont opt-in et au premier plan ; aucune tâche d’arrière-plan ni bascule réelle sans autorisation. Laisser le plugin historique opérationnel. Nettoyer les branches obsolètes après vérification des références conservées et accord du propriétaire. Les nouvelles fonctionnalités de la [feuille de route](roadmap.md) restent hors périmètre. La présente fiche est un état documenté, pas une preuve d’absence de bug.
