# Consignes de reprise Alfred

Lire d'abord [index.md](index.md) et [l'état actuel vérifié](docs/etat-actuel.md). Sélectionner la fiche de domaine pertinente puis ses fichiers sources et tests.

- Suivre le point d'entrée réel indiqué par `mobile/package.json` et les invariants de la fiche. Préserver son identité et ses migrations.
- Préserver les données existantes, le package Android, la branche cumulative et la séparation lecture bancaire/calcul local.
- Ne pas enregistrer de secrets ni de relevés réels dans le dépôt et les tests.
- Mettre à jour la documentation sectorisée lors de chaque changement (sources, invariants, validation, limites), et actualiser l’état de livraison vérifié. Les décisions durables tiennent dans [le registre](docs/decisions.md) ; les statuts historiques et anciens détails restent dans [les archives](docs/historique.md). Ne pas dupliquer le code source, données personnelles ou contenus d’une fiche dans une autre. Vérifier les liens et les contradictions avant de clôturer un lot.
- Consulter les procédures [qualité et livraison](docs/livraison.md), notamment les critères avant livraison. Pour un lot complexe, découper les travaux indépendants, confier l'intégration à un responsable et vérifier le résultat de bout en bout. Un commit poussé n'est ni une publication vérifiée ni un déploiement. La signature protégée et le déploiement Worker suivent chacun leurs autorisations distinctes.

- Regrouper les retours et attendre un feu vert explicite de Manu avant de lancer le développement du lot ; valider une idée ne lance pas les travaux.
