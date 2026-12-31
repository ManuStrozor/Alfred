# Alfred — objectif produit et feuille de route

**Prospectif, pas une description des fonctions livrées.** L'état réel est dans [état actuel](etat-actuel.md). Une validation de principe ne lance pas un lot de développement ou un déploiement.

## Vision

Un comptable personnel supervisé : Alfred possède les données locales et produit les calculs financiers déterministes ; ChatGPT analyse, propose et, à terme, accompagne de manière régulière selon les autorisations du propriétaire. Le propriétaire garde le contrôle, intervient seulement lorsque nécessaire et peut arrêter l'automatisation. Alfred n'initie jamais de paiement, virement ou modification bancaire ; l'accès bancaire est AIS en lecture.

## Qualité continue

Les consolidations et corrections 0.15.x sont livrées ou candidates selon [l'état vérifié](etat-actuel.md). Maintenir une intégration responsable, tests synthétiques et contre-vérification selon les [critères qualité](livraison.md#critères-avant-livraison). Corriger les défauts sur preuves, préserver les données, séparer développement, déploiement et signature.

## 0.16.0 — connecteur privé indépendant (candidat)

Voir [état vérifié](etat-actuel.md) et [préparation/recette](../chatgpt-mcp/README.md). Authentification via Alfred sans Google, partage persistant et actualisation optionnelle au premier plan sont dans le candidat. La mise à niveau des services, la signature, la recette fictive dans ChatGPT web et Android/Dot et la bascule personnelle restent distinctes.

## Après 0.16.0 — automatisations proposées (non Go)

- Étudier la publication sur événement Android en arrière-plan au-delà des événements au premier plan du candidat 0.16.0 ; quotas, autorisation opt-in et visibilité des échecs, sans promettre de temps réel.
- Propositions de modification et de classement regroupées en une liste sélectionnable, validation locale du lot et rejet des cas ambigus ; identités précises, gestion des conflits, transaction locale, tests d'atomicité et de reprise.
- Alertes utiles : écart de tarif, prélèvement inattendu, dérive du budget ou mauvais classement. Pas de notification répétitive.
- Aucun simulateur MCP supplémentaire, aucune écriture bancaire. Les services bancaires restent en lecture, et Alfred conserve les calculs financiers déterministes.

Conception à valider avant développement ; ne pas confondre cette piste avec une fonction livrée.

## Après la 0.16 — autonomie progressive (prospectif)

Étudier les permissions locales granulaires et révocables (lecture, actions autorisées, demandes à confirmer), journal des décisions et des résultats, pause immédiate. Un widget Android de supervision (état, demandes à valider et alertes pertinentes) plutôt qu'une simple barre de raccourcis ; éviter l'exposition des montants sensibles. Tester les modes sans données ou connexion, l'intégrité, le refus, la reprise et la révocation. Aucune commande libre ; les deux formats du widget Donut existant restent indépendants.

Ne pas figer encore les détails d'UX ni des permissions ; proposer un lot et obtenir l'accord avant de coder. Pour l'étude d'architecture IA antérieure (avant v2), voir [archive](historique.md).
