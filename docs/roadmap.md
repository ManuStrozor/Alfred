# Alfred — objectif produit et feuille de route

**Prospectif, pas une description des fonctions livrées.** L'état réel est dans [état actuel](etat-actuel.md). Une validation de principe ne lance pas un lot de développement ou un déploiement.

## Vision

Un comptable personnel supervisé : Alfred possède les données locales et produit les calculs financiers déterministes ; ChatGPT analyse, propose et, à terme, accompagne de manière régulière selon les autorisations du propriétaire. Le propriétaire garde le contrôle, intervient seulement lorsque nécessaire et peut arrêter l'automatisation. Alfred n'initie jamais de paiement, virement ou modification bancaire ; l'accès bancaire est AIS en lecture.

## Qualité continue

Maintenir une intégration responsable, tests synthétiques et contre-vérification selon les [critères qualité](livraison.md#critères-avant-livraison). Corriger les défauts sur preuves, préserver les données, séparer développement, déploiement et signature.

## Chantiers reportés (non Go)

- Échéanciers de pochettes via MCP : travaux préparés mais non déployés. Reprendre uniquement après autorisation explicite, sur la dernière version Android, sans publier le candidat abandonné.
- Transferts prévisionnels récurrents entre comptes : retirés du lot sur décision du propriétaire. Ne pas développer sans nouvelle demande.
- Widget dans une pile Samsung : incident résolu en retirant puis réajoutant l’instance affectée. Aucun diagnostic ou correctif supplémentaire sauf récidive.

## Lot connexion ChatGPT — développement approuvé

- Parcours visuel validé : démarrage dans Alfred, transfert HTTPS vérifié vers le téléphone, validation explicite, finalisation OAuth dans le navigateur d’origine, retour et vérification réelle. Code manuel en secours ; aucune architecture multi-utilisateur ni nouveau service. Retour 0.16.9 : rendre la finalisation robuste après retour au premier plan, bouton explicite si le navigateur bloque le retour automatique. Déploiements Site et signature Android séparément autorisés ; autres Workers inchangés.

## Lot catalogue bancaire — Go reçu (0.16.13)

- Grille sans mini-cartes, logos et noms complets de petite taille ; conserver le défilement fluide et toutes les banques. Aperçu sans mini-cartes validé.
- iBanFirst : le fournisseur renvoie un logo belge pour l’établissement français ; autoriser les chemins de logos pays valides du fournisseur dans Bank et Android, sans relâcher les autres contrôles ni revenir aux images originales. Tests locaux réussis ; compilation officielle, autorisations distinctes de déploiement Bank et signature Android, puis vérification sur téléphone.

## Prochain lot — partage sélectif de l’instantané (non Go)

- Inventaire de 11 familles du contrat réel : comptes et soldes, budget/rythme, pochettes/échéances, opérations, déplacements internes, dépenses/revenus prévus, prévisionnel, cycles/répartition, règles automatiques, salaire, rappels. Un interrupteur par famille, compteurs calculés sur la projection effectivement transmissible après limites, et aperçu du périmètre avant publication. Garder les réglages indépendants de période, libellés et épargne. Aperçu validé par le propriétaire ; développement non autorisé.
- Exclure les champs désactivés et leurs enrichissements/références descriptives dès la sérialisation Android ; références anonymes techniques minimales si indispensables à une famille activée. Aucune valeur absente représentée comme zéro ; le MCP et la passerelle doivent distinguer non partagé de vide, refuser les propositions hors périmètre, respecter les consentements existants. Une nouvelle sélection ne change le partage distant qu’après remplacement confirmé ; éviter la republication automatique avec un périmètre ancien. Migration et compatibilité des publications, tests de confidentialité et de régression à prévoir avant toute livraison. Ne rien déployer ni signer sans Go distinct.

## Pistes non validées

- Pistes d'audit non validées : filtre « Non classées », aperçu d'impact d'une pochette, meilleure présentation du classement automatique. La limitation de données Trade Republic est documentée par Enable Banking ; ne pas inventer d'opération ou de libellé et ne pas changer son import sans nouvelle preuve.
- Préparation de toute modification visuelle selon la [procédure de livraison](livraison.md#critères-avant-livraison) : maquette à valider avant implémentation. Corrections non visuelles regroupées, Go global et autorisations de livraison distinctes conservés.

## Automatisations ultérieures (non Go)

- Étudier la publication sur événement Android en arrière-plan au-delà des événements au premier plan déjà livrés ; quotas, autorisation opt-in et visibilité des échecs, sans promettre de temps réel.
- Synchronisation bancaire à l’arrivée d’une notification d’une banque sélectionnée : chantier distinct de 0.16.4. Permission Android explicite, filtrage local par application bancaire sans stockage ni envoi du texte, regroupement des événements et cooldown par compte, import AIS existant rendu indépendant de l’interface, contrôle des écritures concurrentes et actualisation locale après succès. Pas de garantie temps réel ; validation de sécurité et parcours de fond nécessaires avant développement.
- Étendre éventuellement les lots à d’autres types de modifications, après validation du classement en lot et étude des dépendances entre actions.
- Alertes utiles : écart de tarif, prélèvement inattendu, dérive du budget ou mauvais classement. Pas de notification répétitive.
- Aucun simulateur MCP supplémentaire, aucune écriture bancaire. Les services bancaires restent en lecture, et Alfred conserve les calculs financiers déterministes.

Conception à valider avant développement ; ne pas confondre cette piste avec une fonction livrée.

## Après la 0.16 — autonomie progressive (prospectif)

Étudier les permissions locales granulaires et révocables (lecture, actions autorisées, demandes à confirmer), journal des décisions et des résultats, pause immédiate. Un widget Android de supervision (état, demandes à valider et alertes pertinentes) plutôt qu'une simple barre de raccourcis ; éviter l'exposition des montants sensibles. Tester les modes sans données ou connexion, l'intégrité, le refus, la reprise et la révocation. Aucune commande libre ; les deux formats du widget Donut existant restent indépendants.

Ne pas figer encore les détails d'UX ni des permissions ; proposer un lot et obtenir l'accord avant de coder. Pour l'étude d'architecture IA antérieure (avant v2), voir [archive](historique.md).
