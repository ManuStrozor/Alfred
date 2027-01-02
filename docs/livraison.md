# Qualité, compilation, signature et déploiement

Branche d’intégration unique : `main`. La génération Web historique est archivée ; seules les chaînes de livraison Android et des deux Workers sont actives. Préserver application/package, version sémantique et versionCode croissant. Le code et les tests sont l'autorité ; [état actuel](etat-actuel.md) rassemble les preuves exactes des dernières versions et [archives](historique.md) les anciennes recettes.

## Critères avant livraison

**Liste de contrôle de consolidation et des futurs lots.** Ne pas supposer qu'un test absent réussit ni que l'absence de bug est garantie.

1. Périmètre décidé avec le propriétaire, Go explicite avant développement. Identifier la branche/source réelle et les chemins exécutés ; séparer les travaux indépendants si utile, intégrer une fois et faire une contre-vérification.
   **Validation préalable des changements visuels :** reformuler chaque ajout/correction et l'inscrire au lot suivant. Pour chaque évolution visuelle (écran, composant, style, interaction), fournir à Manu un aperçu illustré fidèle à l'interface existante et au comportement envisagé, avec comparaison avant/après si utile ; attendre sa validation explicite de l'aperçu avant de l'implémenter. Réutiliser les composants et conventions communs ou les faire évoluer de façon cohérente ; aucun rendu divergent décidé unilatéralement. Vérifier ensuite que l'implémentation correspond à l'aperçu validé et que les autres parcours restent cohérents. Les corrections non visuelles sont intégrées au lot sans maquette ; le Go de développement et les autorisations distinctes de déploiement/signature restent obligatoires.
2. Architecture : responsabilités lisibles, composants partagés et règles métier uniques, pas de calcul financier dupliqué. Vérifier graphe d'imports, code/appels/workflows/dépendances inutilisés ; retirer uniquement avec preuve et préserver migrations, données historiques et auxiliaires indispensables aux tests.
3. Données : centimes entiers, dates/limites du cycle, même état avant/après, écritures atomiques, aucun double débit (BOOK/PDNG, rapprochements, provisions, transferts, prévisions), aucune migration destructrice ; rollback, idempotence, réouverture et mise à jour par-dessus la version signée.
4. Confidentialité : lecture AIS uniquement, clés distinctes, aucun secret ou donnée réelle dans tests/logs, commandes MCP typées autorisées, refus, expiration, révision, révocation, absence de rejeu et contrôle des effets. Tests de sécurité synthétiques.
5. Performance : vérifier sur le chemin utilisé les chargements, invalidations, listes/pagination, animation/gestes, mémoire/réseau ; mesurer autant que possible avec un scénario reproductible plutôt qu'affirmer un gain sans preuve.
6. Tests : ciblés puis régression, typage, contrats backend, SQLite réelle, gestes JVM, test de parcours Android si la surface l'exige, uniquement fixtures. Contrats transversaux sur tous les panneaux inférieurs (poignée, extérieur, Retour Android ; aucun verrou permanent) et contrôles des conflits de gestes avant livraison. [Test transversal](../mobile/tests/release-0166-sheet-dismissal.test.mjs). Distinguer assertions, test d'émulateur et essai sur appareil. Documenter les limites et vérifications non faites.
7. Mémoire : mettre à jour fiche(s) du domaine, [décisions](decisions.md) uniquement pour les invariants durables ; registre prospectif distinct [roadmap](roadmap.md). Vérifier que les liens relatifs pointent vers des chemins présents, qu'aucune fiche active ne contredit les décisions actuelles, que l'historique reste accessible et sans doublons actifs. Après validation, actualiser [état actuel](etat-actuel.md) avec versions, SHA, preuves et anomalies ouvertes. Ne jamais archiver de chiffres, libellés ou références personnelles de l'utilisateur.
8. Une seule compilation officielle du lot final (après tests rapides), puis signature protégée séparément approuvée. Un changement purement documentaire n'exige pas de version ni de compilation si hors chemins ci-dessous.

## Tests sans banque réelle
| Commande depuis la racine (ou cwd précisé) | Portée |
|---|---|
| `cd mobile && npm ci && npm run typecheck && npm test` | Tests TypeScript/Node du domaine, data, UI logique ; Node >=22.6 (CI 24) |
| `node --test bank-worker/tests/*.test.mjs` | Contrats Worker et adaptateur simulé |
| `python3 bank-worker/tests/activation_test.py` | Activation locale fictive et sans clé/déploiement |
| `cd bank-worker && npx --yes --package workerd@1.20261223.1 workerd test tests/workerd-compat.capnp` | Régression runtime Cloudflare (versions épinglées à vérifier dans workflow) |
| `node --test chatgpt-mcp/relay/*.test.mjs` | Contrats du relais et stockage simulé |
| `npx --yes --package workerd@1.20261223.1 workerd test chatgpt-mcp/relay/tests/workerd-compat.capnp` | Durable Object SQLite du relais, reprise, expiration et reçus tardifs |
| `ALFRED_RELAY_MODULE=file://$PWD/chatgpt-mcp/relay/worker.mjs node --test chatgpt-mcp/relay/contracts/worker/*.test.js` | Régressions des contrats historiques partagés et du relais v2, avec fixtures |
| `cd mobile && javac -d /tmp/alfred-pull-test native/pull/PullGesture.java native/pull/PullGestureTest.java && java -cp /tmp/alfred-pull-test fr.manu.alfred.banque.PullGestureTest` | Automate natif et géométrie de traction, sans émulateur (CI ajoute SheetGestureTest et vecteurs natifs) |
| `cd chatgpt-mcp && npm ci && npm test` | Recette OAuth/MCP/relais/passerelle définitive en Workerd fictif ; découverte OAuth et moteur mobile vérifiés |

Source d'autorité pour la liste exacte : [mobile/package.json](../mobile/package.json) et [enable-banking-cloudflare.yml](../.github/workflows/enable-banking-cloudflare.yml), [alfred-mcp-ci.yml](../.github/workflows/alfred-mcp-ci.yml). Les tests Node n'émulent pas l'APK ni la banque réelle ; le workflow exécute aussi wrangler dry-run, runtime et serveur HTTPS local avec faux jeton. L'émulateur Android peut être exécuté par une recette distincte, isolée, sans donnée réelle. Ne pas répéter des CI coûteuses si le blocage est uniquement une fixture : corriger/tester la fixture, sans changer l'application.

## Compilation Android non signée

- Workflow actif [enable-banking-cloudflare.yml](../.github/workflows/enable-banking-cloudflare.yml), push sur `main` selon les chemins filtrés dans le workflow. Node 24, JDK 17, SDK 36. Expo prebuild Android, plugin navigation, contrôles manifest et icône adaptative, Gradle arm64-v8a release non signé. Retrait de la signature debug ; validation aapt, non debuggable, zipalign, absence de signature, SHA256. Tag non signé associé au SHA exact, interdit à l'installation.
- À partir du candidat 0.15.1 : compilation avec droits de lecture uniquement et actions épinglées ; contrôle du hash dans le job de publication séparé, seul autorisé à écrire la release. Découverte automatique des tests `mobile/tests/*.test.ts` et `*.test.mjs`, contrôle d’identité unique.
- Gradle home isolé + cache de compilation stable setup-gradle ; ne pas renommer job/workflow/branche sans nécessité. Cache compilation séparé de signature. Gains mesurés historique environ 6m → 3m cache chaud ; une modification native ou cache froid peut rallonger.
- Version dans [app.json](../mobile/app.json) et package.json/lock, nom/numéro des vérifications et artifact dans le workflow ; conserver `fr.manu.alfred.banque`.
- Une modification **sous ces chemins** peut déclencher le build même pour un README. Pour un lot seulement documentaire, grouper les textes dans `docs/` et les liens racine, sans bump ni modification du workflow. L'ancien workflow `mobile-apk.yml` a été retiré ; historique dans [Git](historique.md).

## Signature et livraison (aucune approbation par agent)

1. Attendre CI verte sur le commit final, vérifier tag, package/versionCode, SHA non signé. Demande dédiée sur branche `alfred-signing` au workflow protégé (distinct du build). Cette branche a sa propre configuration de signature, vérifier la demande exacte avant toute action.
2. Propriétaire approuve via GitHub Actions → Review deployments → environnement `alfred-release-signing` → Approve and deploy. Ne jamais approuver à sa place ou exporter le secret.
3. Vérifier jobs sign/release verts, tag = source finale, apksigner (certificat historique), manifeste, SHA256 exact d'APK publiée, URL directe APK ; pas ZIP. Fournir lien APK après publication vérifiée ; installation de mise à jour sans effacer base. Essai sur téléphone par le propriétaire ; distinguer ce qu'il a réellement vérifié.
4. Si doc seule, fichiers hors chemins build Android : pas de bump, pas de build ni de signature nécessaire. Ne pas re-signer une source ancienne/intermédiaire.

## Services de production distincts

**Nommage définitif et sobriété des services :** préparer les changements sur les services finaux, avec leurs noms, descriptions et URL propres. Tester localement ou en CI sur données fictives et le code destiné à la production, sans créer de Workers, Sites ou plugins temporaires de test. Corriger le candidat jusqu’à validation, puis déployer le service définitif avec l’accord distinct du propriétaire. Ne pas tester destructivement en production ni remplacer une connexion active par un service non vérifié. Toute migration doit préserver la disponibilité des fonctions et les données locales ; le propriétaire peut choisir de réappairer ou de republier un instantané si nécessaire, sans ajouter de mécanisme pour sauver une copie distante recréable. Retirer un ancien service seulement après validation et autorisation. Pas de suffixe `test` dans un nom public définitif.

Une compilation Android ne déploie ni Alfred Bank ni Alfred MCP/Site. Les branches `alfred-bank` et `alfred-mcp` sont les seules branches reliées à Cloudflare ; y pousser uniquement après le Go de déploiement distinct. Demander accord explicite pour version et code exacts. Contrôler hash source, compatibilité protocole, liaison/stockage et secrets existants (noms seulement), absence de donnée bancaire dans réponse publique, version active. Si retour App Links modifié, vérifier association package/certificat publique ; aucun essai avec consentement ou appel réel. Pas de régression vers un ancien Worker incompatible avec le stockage et les sessions actuels. Les builds natifs Cloudflare surveillent les dossiers du composant concerné ; pas de déploiement d’aperçu. Vérifier la révision réellement active et le résultat du build. Les secrets ne sont pas dans Git. Voir [Banques](banques.md) et [Connexion ChatGPT](chatgpt.md#déploiements-et-maintenance).

## Reprise après interruption

Identifier le SHA de la branche, le SHA binaire et le run GitHub correspondant, puis le dernier statut vérifié. Les statuts « en développement », « compilation », « signature à approuver », « publiée vérifiée », « à valider sur téléphone » sont distincts et ne peuvent pas être déduits d'un numéro de version. Les anciens jalons et notes détaillées sont conservés dans [archives](historique.md).
