# Qualité, compilation, signature et déploiement

> **0.14.3 candidat (code75)** : [publication directe chiffrée](chatgpt.md), tests contrat relais, vecteur Java/WebCrypto, typage mobile, compilation native et validation du Site séparée. Ne pas signer avant mise en service autorisée du relais. Worker bancaire inchangé.

> **0.14.2 (code74)** : [tests de projection/export](../mobile/tests/release-0142.test.mjs), limites du contrat Site, confidentialité, cohérence PDNG/BOOK et raccordement Android SAF. Recette physique : sélection d’un compte, autorisation, export, annulation, import fictif sur le Site et suppression. Aucun Worker modifié.

> **0.13.19 (code71)** — [Tests](../mobile/tests/release-01319.test.mjs) : masquage de chaînes monétaires mixtes, champs monétaires identifiés, pourcentages, dates, identifiants et graphiques conservés, invariants d’affichage de tous les secteurs. Recette Android : activer/désactiver dans Paramètres, vérifier Budget, calendrier, Pochettes, opérations, prévisionnel, alertes et TalkBack ; saisir un montant décimal puis contrôler après désactivation. Pas d’émulateur ni de données réelles dans le pipeline. Worker inchangé.

> **0.13.18 (code70)** — [Tests](../mobile/tests/release-01318.test.mjs) : largeur extérieure mesurée pour plusieurs formats Android, échelle des douze JPEG, opacités et points continus, retour/interruption, masquage, mouvements réduits, raccordement natif. Pas d’émulateur ni de capture d’APK dans le pipeline courant. Recette après signature : vérifier sur téléphone bords et arrondis, soleil circulaire, lisibilité du mois, fondu aller-retour des comptes, points immobiles, deux thèmes, longueurs différentes des pochettes. Worker inchangé.

> **0.13.17 (code69)** — présentation et navigation uniquement, sans migration ni changement Worker. [Tests](../mobile/tests/release-01317.test.mjs) : hauteur long/court, calque météo par compte, séparateurs, titres et accès direct au panneau. Vérifier physiquement les transitions et le clavier, puis la signature protégée selon la procédure.

> **0.13.16** : le seul pipeline Android courant de la branche est `enable-banking-cloudflare.yml`. Les workflows Android historiques restent consultables dans leurs anciens commits/branches ; signature protégée séparée inchangée. [Audit](audit-01316.md).


**Branche Android de travail :** `android/alfred-build` cumulative ; ne pas pousser main ni modifier workflow de déploiement GAS pour Android. Préserver la version sémantique à trois chiffres, `versionCode` monotone. Les identifiants de workflow/champs de version doivent correspondre à la source réelle.

## Tests sans banque réelle
| Commande depuis la racine (ou cwd précisé) | Portée |
|---|---|
| `cd mobile && npm ci && npm run typecheck && npm test` | Tests TypeScript/Node du domaine, data, UI logique ; Node >=22.6 (CI 24) |
| `node --test bank-worker/tests/*.test.mjs sandbox/enable-banking/adapter.test.mjs` | Contrats Worker et adaptateur simulé |
| `python3 bank-worker/tests/activation_test.py` | Activation locale fictive et sans clé/déploiement |
| `cd bank-worker && npx --yes --package workerd@1.20261223.1 workerd test tests/workerd-compat.capnp` | Régression runtime Cloudflare (versions épinglées à vérifier dans workflow) |
| `cd mobile && javac -d /tmp/alfred-pull-test native/pull/PullGesture.java native/pull/PullGestureTest.java && java -cp /tmp/alfred-pull-test fr.manu.alfred.banque.PullGestureTest` | Automate natif et géométrie de traction, sans émulateur (CI ajoute SheetGestureTest pour les panneaux) |
| root `npm test` | GAS historique (Jest), si périmètre GAS touché seulement |

Source d'autorité pour la liste exacte : [mobile/package.json](../mobile/package.json) et [enable-banking-cloudflare.yml](../.github/workflows/enable-banking-cloudflare.yml). Les tests Node n'émulent pas l'APK ni la banque réelle ; le workflow exécute aussi wrangler dry-run et serveur HTTPS local avec faux jeton : pas de production. Utiliser uniquement données synthétiques ; aucune activation de consentement réel.

## Compilation Android non signée
- Workflow actif [enable-banking-cloudflare.yml](../.github/workflows/enable-banking-cloudflare.yml), push sur branche cumulative + changements `mobile/**`, `bank-worker/**` ou fichier workflow. Node 24, JDK 17, SDK 36. Expo prebuild Android, plugin navigation, contrôles manifest et icône adaptative, Gradle arm64-v8a release non signé. Retrait de la signature debug ; validation `aapt`, non debuggable, `zipalign`, absence de signature, SHA256. Tag non signé associé au SHA exact, interdit à l'installation.
- Gradle home isolé + cache de compilation stable `setup-gradle` ; ne pas renommer job/workflow/branche sans nécessité. Cache compilation séparé de signature. Gains mesurés historique environ 6m → 3m cache chaud ; une modification native ou cache froid peut rallonger.
- Version dans [app.json](../mobile/app.json) et package.json/lock, nom/numéro des vérifications et artifact dans le workflow. Ne pas modifier le nom de package `fr.manu.alfred.banque`.
- Historique : [mobile-apk.yml](../.github/workflows/mobile-apk.yml) est l'ancien build démo debug, **pas** le workflow à utiliser pour livrer le budget réel.

## Signature et livraison (aucune approbation par agent)
1. Attendre CI verte sur le commit final, vérifier tag, package/versionCode, SHA non signé. Demande dédiée sur branche `android/alfred-release-signing` au workflow protégé (distinct du build). Cette branche a sa propre configuration de signature, vérifier la demande exacte avant toute action.
2. Propriétaire approuve via GitHub Actions → Review deployments → environnement `alfred-release-signing` → Approve and deploy. Ne jamais approuver à sa place ou exporter le secret. Pour dépannage historique voir [SIGNER-ANDROID.md](../bank-worker/migration/SIGNER-ANDROID.md), qui n'est pas le flux CI courant.
3. Vérifier jobs sign/release verts, tag = source finale, `apksigner` (certificat historique), manifeste, SHA256 exact d'APK publiée, URL directe APK ; pas ZIP. Fournir lien APK après publication vérifiée ; installation de mise à jour sans effacer base. Téléphone doit être testé par utilisateur.
4. Si doc seule, fichiers hors chemins build Android : pas de bump, pas de build ni de signature nécessaire. Ne pas re-signature d'une source ancienne/intermédiaire.

## Worker production distinct
Une compilation Android ne déploie pas le Worker. Demander accord explicite pour la version et le code exact avant production ; ne jamais déployer incidemment. Contrôler hash source, compatibilité protocole, liaison OWNER / secrets existants (noms seulement), absence de donnée bancaire dans réponse publique, version active. Si retour App Links modifié, vérifier association package/certificat publique ; ne pas tester avec consentement ou appel réel. Ne pas revenir à Worker antérieur 0.8 en présence de connexions supplémentaires. Vérifier l'état réel avant annoncer livraison.

## Reprise
Dernier run signé, source et tests dans [Décisions](decisions.md). Pour une nouvelle release préciser « en développement », « compilation », « signature à approuver », « publiée vérifiée », « à valider sur téléphone » ; les statuts ne sont pas interchangeables.


### 0.13.12 — Pochettes et objectifs
Version Android 0.13.12 (code64). Worker inchangé. Migration SQLite additive 12 ; tests de progression, migration et panneau.

### 0.13.13 — Correctif fermeture des panneaux

Android 0.13.13 (code65), Worker inchangé, aucune migration. Correctif du driver mélangé et du cycle de vie des panneaux ; tests dédiés `release-01313.test.mjs` (driver simulé et contrat de raccordement). Validation physique du retour, croix, extérieur et glissement requise sur APK signé.

0.13.15 : le workflow vérifie en plus l'automate Java de fermeture et les fichiers natifs copiés au prebuild. Aucun émulateur Android dans le workflow privé ; la validation tactile physique reste séparée.
