# Consignes de reprise Alfred

Lire d'abord [index.md](index.md). Pour une tâche Android, sélectionner la fiche de domaine pertinente puis ses fichiers sources et tests ; ne pas charger les guides historiques GAS par défaut.

- Suivre le point d'entrée réel indiqué par `mobile/package.json` et les invariants de la fiche. Ne pas traiter les anciens écrans de prototype comme l'APK courante.
- Préserver les données existantes, le package Android, la branche cumulative et la séparation lecture bancaire/calcul local.
- Ne pas enregistrer de secrets ni de relevés réels dans le dépôt et les tests.
- Mettre à jour la documentation sectorisée lors de chaque changement (sources, invariants, validation, limites), et actualiser les décisions durables uniquement. Ne pas dupliquer le code source ni gonfler l'index.
- Consulter les procédures [qualité et livraison](docs/livraison.md). Un commit poussé n'est ni une publication vérifiée ni un déploiement. La signature protégée et le déploiement Worker suivent chacun leurs autorisations distinctes.

Pour une tâche concernant l'ancienne Web App uniquement, [README.md](README.md) et [CLAUDE.md](CLAUDE.md) décrivent son architecture historique.

- Regrouper les retours et attendre un feu vert explicite de Manu avant de lancer le développement du lot ; valider une idée ne lance pas les travaux.
