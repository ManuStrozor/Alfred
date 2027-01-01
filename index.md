# Alfred — mémoire du projet

**Entrée unique pour les personnes et les agents.** Lire en premier [l’état actuel vérifié](docs/etat-actuel.md), puis uniquement la fiche métier pertinente et ses sources/tests. Android autonome est la génération active (branche `android/alfred-build`) ; Google Apps Script (GAS) est seulement l’héritage historique, notamment pour la migration ponctuelle et l’inspiration graphique.

| Sujet | Source documentaire de référence |
|---|---|
| Version livrée, candidat, déploiement, tests et limites actuelles | [État actuel](docs/etat-actuel.md) |
| Architecture et point d’entrée | [Architecture](docs/architecture.md) |
| Règles durables de conception et de collaboration | [Décisions](docs/decisions.md) |
| Objectif produit, automatisations 0.16 proposées et travaux non autorisés | [Feuille de route](docs/roadmap.md) |
| Flux local et recalcul après mutation | [Actualisation locale](docs/actualisation-locale.md) |
| SQLite, migrations et intégrité | [Données](docs/donnees.md) |
| Budget entre paies, provisions, pochettes, calendrier, prévisions, rythme | [Budget](docs/budget.md) |
| Opérations, classement, identité, filtres et historique | [Opérations](docs/operations.md) |
| Comptes, soldes, épargne | [Comptes](docs/comptes.md) |
| Lecture AIS, consentements, erreurs et contrat RPC | [Banques](docs/banques.md) |
| Connexion ChatGPT (instantanés et commandes locales) | [Connecteur ChatGPT](docs/chatgpt.md) |
| Contrat enrichi des instantanés 0.16.5 | [Instantanés](docs/instantanes.md) |
| Secrets, accès et confidentialité | [Sécurité](docs/securite.md) |
| Carte des pages et bibliothèque commune | [Composants](docs/composants.md) |
| Ergonomie, gestes, accessibilité et thème | [Interface](docs/interface.md) |
| Widget Donut Android | [Widget](docs/widget.md) |
| Rappels locaux d’échéance | [Notifications](docs/notifications.md) |
| Critères qualité et procédure de release | [Livraison](docs/livraison.md) |
| Anciennes versions, études et audits | [Archives](docs/historique.md) |

## Reprise et maintenance

Le code et les tests priment sur les notes ; vérifier l’état publié, pas seulement la branche. Garder la mémoire courte, distinguer actuel/historique/proposé et ne pas dupliquer une décision. Mettre à jour la ou les fiches touchées et l’état vérifié au fil du travail. Le détail de l’ancienne version reste dans Git. Voir [critères documentaires et de livraison](docs/livraison.md#critères-avant-livraison). Ne jamais ajouter de données financières réelles, de secrets ou de références de session à la documentation.

Une idée validée ne constitue pas un lancement : respecter le feu vert explicite de Manu avant le développement ; déploiement et signature restent séparément autorisés. 
