# Archives — références historiques (non canoniques)

Les anciennes décisions, spécifications, tests, deltas et parcours restent traçables. Un fichier historique n'est pas une spécification de l'APK courante. Utiliser [l'index actif](../index.md) et [l'état vérifié](etat-actuel.md) en premier. Les liens figés ci-dessous conservent leur révision originale, même lors de prochaines évolutions.

| Archive | Périmètre |
|---|---|
| [État vérifié et recette de la 0.16.0 avant retrait historique](https://github.com/ManuStrozor/Alfred/blob/966fb5366136b576bf44227fb8ed88bb453b1c44/docs/etat-actuel.md) | Déploiements, essais, résolution OAuth, APK signée, preuves et versions antérieures 0.15.x. Les anciens services ne sont plus actifs. |
| [Contrat de transition 0.16.0](https://github.com/ManuStrozor/Alfred/blob/966fb5366136b576bf44227fb8ed88bb453b1c44/docs/chatgpt.md) | Anciennes compatibilités et double connexion, désormais retirées côté service. |
| [État vérifié après livraison 0.15.6](https://github.com/ManuStrozor/Alfred/blob/60de14b783e0f00e87d5525164c4fdf88a0be0c0/docs/etat-actuel.md) | Preuves de livraison 0.15.6, avant candidature 0.15.7 |
| [État vérifié après livraison 0.15.5](https://github.com/ManuStrozor/Alfred/blob/bb49f3fdbcf38824cb88da8d327cd0660b64aec1/docs/etat-actuel.md) | Preuves de livraison et validation sur téléphone, avant candidature 0.15.6 |
| [État vérifié après livraison 0.15.4](https://github.com/ManuStrozor/Alfred/blob/f32cd5ab47d2727f99d1e0e27e4d1a797f24d770/docs/etat-actuel.md) | Preuves de livraison 0.15.4, avant candidature 0.15.5 |
| [Registre des décisions avant consolidation](https://github.com/ManuStrozor/Alfred/blob/30a5d73b270161052cfd1005aed63c43596f7704/docs/decisions.md) | Repères 0.4.x à 0.13.x, anciens statuts et décisions remplacées |
| [Procédures et recettes de jalons](https://github.com/ManuStrozor/Alfred/blob/30a5d73b270161052cfd1005aed63c43596f7704/docs/livraison.md) | Anciennes releases, références à retrouver à leur SHA ; workflows retirés |
| [Ancien connecteur v1 / export manuel](https://github.com/ManuStrozor/Alfred/blob/30a5d73b270161052cfd1005aed63c43596f7704/docs/chatgpt.md) | 0.14.2–0.14.3, compatibilité antérieure |
| [Note de release v2](https://github.com/ManuStrozor/Alfred/blob/30a5d73b270161052cfd1005aed63c43596f7704/docs/chatgpt-0150.md) | Candidature, correctifs, procédure avant mise en production |
| [Interface et deltas par version](https://github.com/ManuStrozor/Alfred/blob/30a5d73b270161052cfd1005aed63c43596f7704/docs/interface.md) | Anciennes cartes, gestes et personnalisation, deltas 0.12–0.14 |
| [Cartographie des parcours 0.12.4](parcours/index.md) | Audit d'origine, deltas ultérieurs historiques |
| [Étude d'interface / personnalisation](parcours/personnalisation.md) | Profils avancés abandonnés ; widgets Donut désormais livrés |
| [Étude initiale IA](parcours/connecteur-ia.md) | Architecture prospective avant implémentation du connecteur |
| [Audit 0.13.16](audit-01316.md) | Nettoyage des prototypes sans destruction de données |
| [GAS](../README.md) et [consignes GAS](../CLAUDE.md) | Ancienne Web App ; aucune dépendance d'exécution de l'APK actuelle |
| [Répertoire des anciens jalons](https://github.com/ManuStrozor/Alfred/tree/30a5d73b270161052cfd1005aed63c43596f7704/mobile) | Fiches versionnées avant la consolidation ; consulter par besoin, pas automatiquement |

Les README locaux sous `mobile/`, `bank-worker/` et `chatgpt-relay/` ainsi que les références de migration dans `.agents/skills/alfred-android/references/` peuvent conserver des instructions ou statuts de leur époque. Ils ne sont pas la source de statut de déploiement. Pour éviter une compilation APK sans modification binaire, la consolidation documentaire du 31/12/2026 est limitée aux chemins hors déclencheurs de build ; mettre à jour ces documents historiques seulement lorsqu'un prochain changement de code légitime la compilation ou lorsque les filtres CI seront modifiés avec accord.

En cas d'incohérence, vérifier le code au SHA concerné, puis la fiche **active** du domaine. Les sources et notes remplacées sont préservées dans Git ; ne pas recopier des passages historiques en documentation active sans validation.
