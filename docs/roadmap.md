# Alfred — objectif produit et feuille de route

**Prospectif, pas une description des fonctions livrées.** L'état réel est dans [état actuel](etat-actuel.md). Une validation de principe ne lance pas un lot de développement ou un déploiement.

## Vision

Un comptable personnel supervisé : Alfred possède les données locales et produit les calculs financiers déterministes ; ChatGPT analyse, propose et, à terme, accompagne de manière régulière selon les autorisations du propriétaire. Le propriétaire garde le contrôle, intervient seulement lorsque nécessaire et peut arrêter l'automatisation. Alfred n'initie jamais de paiement, virement ou modification bancaire ; l'accès bancaire est AIS en lecture.

## Qualité continue

Maintenir une intégration responsable, tests synthétiques et contre-vérification selon les [critères qualité](livraison.md#critères-avant-livraison). Corriger les défauts sur preuves, préserver les données, séparer développement, déploiement et signature.

## Chantiers reportés (non Go)

- Transferts prévisionnels récurrents entre comptes : retirés du lot sur décision du propriétaire. Ne pas développer sans nouvelle demande.
- Widget dans une pile Samsung : incident résolu en retirant puis réajoutant l’instance affectée. Aucun diagnostic ou correctif supplémentaire sauf récidive.

## Lot connexion ChatGPT — développement approuvé

- Parcours visuel validé : démarrage dans Alfred, transfert HTTPS vérifié vers le téléphone, validation explicite, finalisation OAuth dans le navigateur d’origine, retour et vérification réelle. Code manuel en secours ; aucune architecture multi-utilisateur ni nouveau service. Retour 0.16.9 : rendre la finalisation robuste après retour au premier plan, bouton explicite si le navigateur bloque le retour automatique. Déploiements Site et signature Android séparément autorisés ; autres Workers inchangés.

## Lot Android et MCP 0.16.16 — développement approuvé

- Icônes du menu : symbole Blossom OpenAI (forme originale, teinte identique aux autres icônes du menu selon le choix du propriétaire pour son usage personnel ; vérifier la charte officielle avant distribution publique), compteur pour Rythme et confort, camembert pour Réglages du budget, relevé pour Opérations. Réutiliser la bibliothèque d'icônes et les dimensions communes. Barre d'état Android : remplacer la cloche par la silhouette monochrome du logo Alfred, fond transparent, teintée par le système. Aperçu harmonisé validé ; aucune modification du comportement des rappels ni des services.
- Règles automatiques : lors du choix manuel d'un débit pour créer une règle, retirer les opérations effectivement couvertes par une règle déjà enregistrée (même compte et critère vérifié, y compris règle désactivée), sans supprimer ni reclasser les opérations, sans masquer les règles elles-mêmes. Ne pas assimiler un mandat simplement suspecté à une correspondance confirmée ; préserver les parcours de vérification. Pas de changement de rendu du sélecteur. Go de développement donné le 2 janvier.

- Échéanciers des pochettes via MCP : reprendre le travail préparé en 0.16.6 sur la source actuelle, jamais publier l'ancien candidat. Patch borné de l'échéancier d'une pochette existante (première date, cadence, fin et tarifs futurs), aperçu Avant/Après normal, validation locale et préservation de l'historique, des échéances soldées et des provisions. Famille pochettes autorisée, preuve locale, refus, expiration, révision, et accès serveur vérifiés ; pas d’écriture bancaire. Déploiement MCP distinct, aucun nouveau service.
- Synchronisation sur notification dans Comptes → Connexions bancaires : activation facultative, choix des banques connectées et applications Android correspondantes sans permission de visibilité globale, consentement système distinct et vérification de révocation. Listener filtre uniquement l'identité de l'application sélectionnée, n’extrait ni ne conserve ni ne transmet le contenu des notifications ; événement regroupé et délai minimum 5 min par compte ; réutiliser le parcours AIS existant en arrière-plan, écritures sérialisées et actualisation locale après succès, sans renouvellement interactif ni requête de paiement. Refuser les déclencheurs non autorisés, les sessions expirées et les états ambigus ; aucun affichage d’un succès non confirmé.
- Snapshot en arrière-plan : option explicite « Même en arrière-plan » dans l’aperçu d’autorisation, désactivée initialement, active seulement avec l’actualisation automatique. Exécuter le même moteur de publication locale après lecture confirmée (y compris synchro réussie si autorisée), limiter et regrouper les travaux, conserver strictement les familles/comptes/labels et consentements existants, suspendre si demande ou reçu en attente, publication non confirmée, masquage ou changement de portée. Révocation et arrêt coupent les tâches. Utiliser le planificateur Android compatible SDK 54 et un seul circuit partagé ; publier sans ouvrir d’écran et sans réimplémenter les calculs financiers. Délai Android non garanti, vérifier sur appareil après livraison. Aucune lecture bancaire additionnelle juste pour publier un snapshot.
- Les aperçus supplémentaires et le Go global ont été validés. Tester concurrence, arrêt, révocation, réseau/batterie, redémarrage, quotas et parité du partage. Pas de service de test provisoire ; déploiement MCP et signature séparément autorisés.

## Pistes non validées

- La limitation de données Trade Republic est documentée par Enable Banking ; ne pas inventer d'opération ou de libellé et ne pas changer son import sans nouvelle preuve.
- Préparation de toute modification visuelle selon la [procédure de livraison](livraison.md#critères-avant-livraison) : maquette à valider avant implémentation. Corrections non visuelles regroupées, Go global et autorisations de livraison distinctes conservés.

## Automatisations ultérieures (non Go)

- Étendre éventuellement les lots à d’autres types de modifications, après validation du classement en lot et étude des dépendances entre actions.
- Alertes utiles : écart de tarif, prélèvement inattendu, dérive du budget ou mauvais classement. Pas de notification répétitive.
- Aucun simulateur MCP supplémentaire, aucune écriture bancaire. Les services bancaires restent en lecture, et Alfred conserve les calculs financiers déterministes.

Conception à valider avant développement ; ne pas confondre cette piste avec une fonction livrée.

## Pistes Android natives (prospectif, non Go)

- Verrouillage facultatif de l'interface et/ou des actions sensibles via authentification système (empreinte ou code), à distinguer du chiffrement des secrets et du fonctionnement en arrière-plan.
- Scanner localement les tickets de caisse et recevoir un justificatif depuis le partage Android (photo, fichier ou texte explicitement choisi, pas d'accès global aux fichiers) ; proposer un rapprochement sans créer de dépense en double, validation locale. Conserver les pièces seulement avec une action explicite.
- Tuiles/raccourcis système pour les actions fréquentes (synchroniser, suspendre les automatismes) et widget de supervision ci-dessous ; aucun montant privé sur écran verrouillé.
- Ne pas demander d'accès SMS, contacts ou localisation sans besoin métier concret. Autorisations minimales, facultatives et révocables, une fonction justifiée à la fois.

## Après la 0.16 — autonomie progressive (prospectif)

Étudier les permissions locales granulaires et révocables (lecture, actions autorisées, demandes à confirmer), journal des décisions et des résultats, pause immédiate. Un widget Android de supervision (état, demandes à valider et alertes pertinentes) plutôt qu'une simple barre de raccourcis ; éviter l'exposition des montants sensibles. Tester les modes sans données ou connexion, l'intégrité, le refus, la reprise et la révocation. Aucune commande libre ; les deux formats du widget Donut existant restent indépendants.

Ne pas figer encore les détails d'UX ni des permissions ; proposer un lot et obtenir l'accord avant de coder. Pour l'étude d'architecture IA antérieure (avant v2), voir [archive](historique.md).
