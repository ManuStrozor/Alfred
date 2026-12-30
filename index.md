# Alfred — index de connaissance du projet

**0.15.0 (candidat)** : [publication enrichie persistante et demandes ChatGPT approuvées dans Alfred](docs/chatgpt-0150.md) ; relais et Site v5 à mettre en service séparément.

**0.14.2** : [Connexion ChatGPT](docs/chatgpt.md), export volontaire du résumé budgétaire local vers le Site privé ; aucune synchronisation automatique.

**0.14.0** : [architecture des composants et pages](docs/composants.md), bibliothèque commune et pagination synchronisée, carte Transactions récentes par compte.

**Entrée pour humains et IA.** 0.14.1 : [widget Donut Android](docs/widget.md), projection locale et confidentialité ; 0.13.19 : masquage limité aux montants, rendu et indicateurs conservés ([interface](docs/interface.md)) ; 0.13.18 : décor météo plein cadre fixe avec fondu au glissement, pagination fixe animée ([interface](docs/interface.md)) ; 0.13.17 : carrousels et panneaux épurés, [interface](docs/interface.md), [opérations](docs/operations.md) ; 0.13.16 : [audit et assainissement](docs/audit-01316.md), panneaux solidaires et parcours PDNG/BOOK unifiés ; [deltas de parcours](docs/parcours/index.md) et [interface](docs/interface.md). Application Android de gestion budgétaire personnelle. Deux générations coexistent : Android autonome (prioritaire sur `android/alfred-build`) et ancienne Web App Google Apps Script (GAS, historique). Ne pas confondre leurs modèles, écrans ni workflows.

## Lire seulement ce qui concerne la tâche

| Secteur / symptôme | Fiche de référence |
|---|---|
| Point d'entrée, composants, héritage GAS | [Architecture](docs/architecture.md) |
| Parcours exécutés Android 0.12.4, états, variantes, tests et limites | [Cartographie des parcours](docs/parcours/index.md) |
| Propositions historiques et widgets Android à terme (la personnalisation avancée a été abandonnée) | [Étude UX](docs/parcours/personnalisation.md) |
| Connexion ChatGPT en lecture seule : publication directe chiffrée et export manuel | [Connexion ChatGPT](docs/chatgpt.md) · [Étude connecteur IA](docs/parcours/connecteur-ia.md) |
| Actualisation après action, invalidation, changement de jour, matrice des dérivés | [Actualisation locale](docs/actualisation-locale.md) |
| SQLite, migration, intégrité, suppression | [Données](docs/donnees.md) |
| Budget, paie, météo, pochettes, renouvellements, objectifs | [Budget et provisions](docs/budget.md) |
| Opérations, rapprochement, filtres, historique, doublons | [Opérations](docs/operations.md) |
| Comptes, soldes, épargne, virements | [Comptes et épargne](docs/comptes.md) |
| Connecter une banque, consentement, contrats HTTP, erreurs, synchronisation | [Banques et Worker](docs/banques.md) |
| Secrets, accès, sécurité et confidentialité | [Sécurité](docs/securite.md) |
| Interface, navigation, gestes, thème et alertes | [Interface](docs/interface.md) |
| Tests, scénarios, compilation, signature et déploiement | [Qualité et livraison](docs/livraison.md) |
| Historique des décisions et limites réelles | [Décisions et limites](docs/decisions.md) |

## Règles de lecture et de mise à jour

1. Lire cet index, **une fiche secteur**, puis uniquement ses sources et tests pertinents. Lire un autre secteur seulement si son invariant est affecté. Les liens relatifs visent le code versionné du dépôt ; pas besoin de charger tout le répertoire.
2. Distinguer **implémenté** (sources), **vérifié CI** (run exact), **vérifié utilisateur** (essai réel), **à vérifier**. Le code et les tests priment sur les notes historiques ; ne pas déduire une validation bancaire réelle d'un test synthétique.
3. Ne pas copier un ancien document GAS dans Android. Aucune dépendance d'exécution à GAS. Aucune manipulation de secrets, de comptes réels ou de banque par un test automatisé.
4. Mettre à jour la ou les fiches touchées **dans la même évolution** (invariants, chemins, tests, limites) ; garder l'index court. Enregistrer une décision durable dans [Décisions et limites](docs/decisions.md), pas chaque petite correction ni les données utilisateur. Si une fonctionnalité est retirée, le préciser et corriger les références.
5. Pour reprendre après interruption : identifier le SHA de la branche et le run GitHub correspondant, puis le dernier statut vérifié. Numéro Android et état déploiement Worker sont indépendants. Ne jamais supposer que le code poussé est signé ou déployé.

