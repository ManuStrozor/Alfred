# Alfred — objectif produit et feuille de route

**Prospectif, pas une description des fonctions livrées.** L'état réel est dans [état actuel](etat-actuel.md). Une validation de principe ne lance pas un lot de développement ou un déploiement.

## Vision

Un comptable personnel supervisé : Alfred possède les données locales et produit les calculs financiers déterministes ; ChatGPT analyse, propose et, à terme, accompagne de manière régulière selon les autorisations du propriétaire. Le propriétaire garde le contrôle, intervient seulement lorsque nécessaire et peut arrêter l'automatisation. Alfred n'initie jamais de paiement, virement ou modification bancaire ; l'accès bancaire est AIS en lecture.

## Priorité immédiate — consolidation

Lot 0.15.1 autorisé le 31/12/2026, en consolidation et tests isolés, non livré. Avant toute extension, réaliser un audit transversal fondé sur les sources réellement exécutées et tests. Voir les [critères qualité](livraison.md#critères-avant-livraison). Vérifier modularité, composants communs, duplication/code mort et dépendances, cohérence des montants et des projections, écritures/migrations, animations/mémoire, sécurité du plugin et de la banque, documentation. Corrections motivées par preuves ; aucune suppression de données ou réécriture injustifiée. Regrouper les travaux indépendants, une intégration responsable, contre-vérification indépendante si utile. Une seule compilation/signature officielle du lot final. Ne pas prendre « consolidation » pour permission de créer les fonctionnalités ci-dessous.

## Étapes futures proposées, en ordre logique

1. **Validation groupée des modifications locales** : une proposition de lot avec regroupements par catégorie/règle, détail des effets et choix de décocher les cas ambigus avant une confirmation unique. Contrats, identités précises, gestion des conflits, transaction locale, tests d'atomicité et de reprise. Actuellement une proposition à la fois ; aucune rétro-application massive automatique.
2. **Actualisation et surveillance** : publication/synchronisation automatiques seulement après consentement explicite et paramétrable (portée, cadence, révocation, fraîcheur) ; étude de la faisabilité Android en arrière-plan, quotas, expirations et conditions nécessaires. Surveillance budgétaire périodique, alertes utiles et non répétitives, aucune promesse de temps réel. Actuellement actualisation banque explicite, instantané publié volontairement, aucun suivi continu implicite.
3. **Autonomie progressive et supervision** : permissions locales granulaires et révocables (lecture, actions autorisées, demandes à confirmer), journal des décisions et des résultats, pause immédiate. Widget Android de supervision (état, demandes à valider et alertes pertinentes) plutôt qu'une simple barre de raccourcis. Éviter exposition des montants sensibles sur le lanceur. Tester les modes sans données ou connexion, l'intégrité, le refus, la reprise et la révocation. Aucun ordre bancaire, aucune commande libre. Les deux formats du widget Donut existant restent la base visuelle indépendante.

Ne pas figer encore les détails d'UX ni des permissions ; proposer un lot et obtenir l'accord avant de coder. Pour l'étude d'architecture IA antérieure (avant v2), voir [archive](historique.md).
