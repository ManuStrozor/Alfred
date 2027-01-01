# Alfred — état actuel vérifié

Dernière vérification : **1er janvier 2027, 12:40 (Paris)**. Cette fiche est l’unique tableau de bord des versions et preuves de livraison. [Archives figées](historique.md) pour les anciennes versions et recettes ; [contrat courant](chatgpt.md) pour le partage. Vérifier GitHub et la production avant toute annonce nouvelle.

## Production

| Élément | État vérifié |
|---|---|
| Android | **0.16.1**, code 87, signée, publiée et livrée le 01/01 à 12:32. Appairage existant conservé après installation 0.16.1 (capture utilisateur), autorisation et lecture réelle revérifiées. Actualisation automatique activée sur téléphone. |
| Source binaire exacte | [00d9f9f0](https://github.com/ManuStrozor/Alfred/commit/00d9f9f0efdf45dbe92b39597a6ded0d30fc0a5c), branche cumulative `android/alfred-build`. |
| Build et signature | [CI 105](https://github.com/ManuStrozor/Alfred/actions/runs/53131191915) et [signature 68](https://github.com/ManuStrozor/Alfred/actions/runs/53132137287), réussies. [APK signée](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.16.1-68/Alfred-0.16.1.apk), tag `apk-alfred-signed-0.16.1-68` identique au commit source, [fichier SHA256](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.16.1-68/Alfred-0.16.1.apk.sha256) vérifié par le job release ; certificat `3b32a7dbefe23a9b643cf9f5f57dda8cd1d1841b5e9aeb1664fd1b96b60175f2` vérifié. |
| Banque | `alfred`, Worker Cloudflare `68a5bace-05e2-4484-b4bf-9eab9821bcf5` (0.15.1). AIS en lecture seule. |
| MCP indépendant | `alfred-mcp`, Worker `61ff64fc-31a4-4622-9885-a20a32d09e6b`, [déploiement 53126226004](https://github.com/ManuStrozor/Alfred/actions/runs/53126226004), source `4f4cef9d742e023b0763bf00859ed19a3a14a197`, recette de déploiement `7e59380db9bd6e1907a394e4d5ff3601ec3cebbe`. |
| Relais dédié | `alfred-mcp-relay`, version `7279ad73-b956-4c01-be24-fdf2c2ed769c`, objet chiffré isolé ; service nécessaire au MCP et à Android. |
| Site privé unique | [Alfred](https://alfred-passerelle-test.levelstrawberry4.chatgpt.site), projet `appgprj_6b36fe171f008191aa49c9047f15f4cc`, version 4, source Site `8b2ad3c57df1c59152180b07eb7320bd191e3770`, [CI de la passerelle finale](https://github.com/ManuStrozor/Alfred/actions/runs/53128337667), source repo `90350cc281a72f53102403a73950f61646396bc3`. Déployé à 11:56 ; audience propriétaire seule. |
| Plugin unique | [Alfred 1.1.0](https://chatgpt.com/plugins/plugin_asdk_app_sites_b123db4df5b48191880424c5ea95cd11) : fiche et titre Site corrigés le 01/01. Résumé « Assistant budgétaire personnel privé, connecté à Alfred. » Description complète enregistrée via l’éditeur ChatGPT. Le descriptif interne de l’App Sites reste celui d’origine, faute de champ d’édition pris en charge ; le contrat et les outils sont définitifs. URL historique de la passerelle conservée pour l’URI OAuth exacte et l’appairage. |

### Retrait définitif de l’ancien service

Autorisé par Manu à 12:09. Suppressions vérifiées au tableau de bord et à la liste des plugins/Sites :
- ancien plugin Site `plugin_asdk_app_sites_22f97e4ce9008191b46dc4be198c74e9` et ancien Site `alfred-demo-budget-mcp` ;
- paquet autonome inutilisable sur ChatGPT Android Plus `plugins_6b36fc4684fc8191acf70f0b7a098f3a` ;
- Worker historique `alfred-chatgpt-relay`, ses versions, sa configuration et son Durable Object historique (absent de la liste des namespaces) ; pas de suppression des autres services.
- Workers finaux et objet bancaire intacts ; seul plugin Alfred actif, un seul Site Alfred propriétaire. Le test d’icône isolé, sans MCP, est hors périmètre.

Après suppression : appel de test du plugin final validé (`connexion_privee`, autorisé, propositions autorisées), lecture du même instantané publié et lecture de son reçu de proposition. Aucun nouvel appairage, aucune mutation Android/bancaire. Jetons Cloudflare temporaires précédemment révoqués ; le jeton Agent préexistant n’a pas été modifié. Les copies GitHub inertes restent à nettoyer séparément si demandé.

## Recette et limites

- 01/01 : autorisation OAuth via le téléphone propriétaire, puis publication réelle sur accord de Manu ; lecture des vues budget/donut/opérations paginées/pochettes/prévisions/cycles/règles/déplacements vérifiée (même génération et cohérence arithmétique). Une proposition de test a été **refusée** sur Android, reçu correspondant vérifié. Pas de modification locale réelle appliquée dans cette recette ; acceptation vérifiée sur données fictives.
- 0.16.0 : intégration synthétique 543 tests Node, 6 Python, 3 Workerd, 4 vecteurs JVM, TypeScript/prebuild ; détails et preuves dans [archives](historique.md). Le build officiel est réussi. Une recette physique exhaustive n'est pas revendiquée.
- Local-first : SQLite, paie-à-paie, import AIS BOOK/PDNG, moteur de budget, pochettes/engagements, prévisions et widget natif. Navigation avec trois écrans principaux, retour sur pages secondaires, transitions 350 ms et flou local sous les titres. Voir [budget](budget.md), [banques](banques.md), [interface](interface.md), [widget](widget.md), [sécurité](securite.md).
- Le partage automatique est optionnel, au premier plan sur consentement explicite ; pas de tâche de fond ni de lecture bancaire par ChatGPT. L’intégration n’est pas un accès direct à SQLite. Aucun chiffre financier personnel consigné ici.

## Consolidation 0.16.1 — signée et publiée

Version **0.16.1/code 87**, source exacte [00d9f9f0](https://github.com/ManuStrozor/Alfred/commit/00d9f9f0efdf45dbe92b39597a6ded0d30fc0a5c), poussée sur `android/alfred-build`. Le client retire le sélecteur, transport et export natif historiques ; coffre MCP, consentements, paramètres et données locales inchangés. Le journal historique chiffré éventuel reste local sans réémission. Tests locaux : 467 mobile, TypeScript, JVM chiffrement/routage, Expo prebuild (version et code cohérents). Source serveur et passerelle identiques aux versions déployées, anciens scripts/config/paquet retirés ; module de contrat et fixtures partagés conservés, CI serveur [53131118285](https://github.com/ManuStrozor/Alfred/actions/runs/53131118285) réussie. [CI intégrée 53131191822](https://github.com/ManuStrozor/Alfred/actions/runs/53131191822) et [build officiel 105](https://github.com/ManuStrozor/Alfred/actions/runs/53131191915) réussis. [Release non signée](https://github.com/ManuStrozor/Alfred/releases/tag/apk-alfred-0.16.1-105) : tag vérifié identique au commit source, APK ARM64 code 87 ; SHA256 `c4a1b65b90d97d42e94f7a7394e691422e89791daf1b88ed81a16f62c090a687`, vérification du fichier de somme effectuée par le job release. Signature autorisée par Manu à 12:28, approuvée sur GitHub puis [publiée avec succès](https://github.com/ManuStrozor/Alfred/releases/tag/apk-alfred-signed-0.16.1-68) à 12:32 ; provenance, certificat attendu, intégrité de l’APK signée par fichier SHA256 et tag source vérifiés. APK transmise ; à 12:40, capture Android montrant la connexion active sans sélecteur historique, actualisation automatique activée et dernier partage confirmé inchangé. Côté ChatGPT, autorisation et lecture du même instantané revérifiées sans réappairage. La capture ne démontre pas à elle seule une nouvelle publication automatique ; tester lors d’un changement réel des données. Aucun déploiement des services actifs.

## Candidat 0.16.2 — développement autorisé, pas déployé

Classement groupé (2 à 100 opérations) : outil MCP et passerelle compatibles, consentement et instantané inchangés ; sélection locale explicite, identification du compte et de la référence, application atomique des seules classifications retenues, reçu compté, publication automatique après reçu confirmé. En cas de résultat incertain, l’automatique reste désactivée jusqu’à vérification et nouvelle autorisation. Les anciennes commandes unitaires et leur appairage restent compatibles. Tests synthétiques mobiles et Workerd, revue indépendante réalisées ; compilation officielle et vérification physique restent distinctes. Déploiements à autoriser séparément dans l’ordre relais, MCP, passerelle ; APK 0.16.2/code 88 à installer seulement après mise à niveau et signature protégée.

## Suite

Valider une nouvelle publication automatique au prochain événement de données local éligible, sans modifier les données ni élargir le partage pour un test. Toute migration d'URL OAuth sera coordonnée et testée séparément ; aucune modification d'URI ici. Nettoyer les branches obsolètes après vérification des références conservées et accord. [Feuille de route](roadmap.md).
