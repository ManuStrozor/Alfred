# Alfred — objectif produit et feuille de route

**Prospectif, pas une description des fonctions livrées.** L'état réel est dans [état actuel](etat-actuel.md). Une validation de principe ne lance pas un lot de développement ou un déploiement.

## Vision

Un comptable personnel supervisé : Alfred possède les données locales et produit les calculs financiers déterministes ; ChatGPT analyse, propose et, à terme, accompagne de manière régulière selon les autorisations du propriétaire. Le propriétaire garde le contrôle, intervient seulement lorsque nécessaire et peut arrêter l'automatisation. Alfred n'initie jamais de paiement, virement ou modification bancaire ; l'accès bancaire est AIS en lecture.

## Qualité continue

Les consolidations et corrections 0.15.x sont livrées ou candidates selon [l'état vérifié](etat-actuel.md). Maintenir une intégration responsable, tests synthétiques et contre-vérification selon les [critères qualité](livraison.md#critères-avant-livraison). Corriger les défauts sur preuves, préserver les données, séparer développement, déploiement et signature.

## 0.16.1 — connecteur privé définitif

Voir [état vérifié](etat-actuel.md) et [contrat](chatgpt.md).

## 0.16.2 — classement en lot (Go du 01/01/2027)

Demande groupée de 2 à 100 classements sur un instantané, sélection globale ou individuelle sur Android, transaction locale atomique et reçu compté. Le plugin reste unique et les autres modifications restent unitaires. Les services et la signature sont soumis à une autorisation distincte.

## 0.16.3 — présentation (Go du 01/01/2027)

Flou supérieur discret pleine largeur, marge basse suffisante, boutons et titre nets ; transition de page plus lente après disposition prête ; titre du mois du cycle Budget déplacé dans la barre supérieure (sans doublon ni espace réservé dans la carte) ; remplissage commun des pochettes, terminées en bas par défaut, tri modifiable et durable. Aucun changement de calcul, de protocole ou de service.

## 0.16.4 — ergonomie et rappels locaux (Go du 01/01/2027, 20:31)

- Ordre personnalisé par compte, réorganisation par poignées horizontales et glisser-déposer animé, persistance automatique ; le tri par avancement reste une présentation du même ordre.
- Rappels locaux Android des échéances de pochettes, facultatifs, délai réglable de 1, 3 ou 7 jours (3 par défaut), aucune notification répétée de la même occurrence, ouvrir la pochette concernée. Respect des permissions, confidentialité et contraintes Android.
- Pourcentages des quatre règles du donut : légende au premier niveau, part du cycle au centre au second niveau ; montants conservés. Contraste des montants du calendrier dans les deux thèmes ; loader central discret à la place du panneau bref d’actualisation, erreurs conservées.
- Le widget de la pile Samsung a été rétabli en retirant puis réajoutant la seule instance affectée ; cause exacte non confirmée. Sur décision de Manu, **aucun diagnostic ou correctif additionnel** sauf récidive.

## 0.16.5 — instantanés enrichis (Go du 01/01/2027)

Voir [contrat des instantanés](instantanes.md). Calculs locaux, échéances et tarifs, provisions, prévisionnel par cycle, rythme initial, rapprochements, règles et qualité du partage. Nouveau périmètre revu sur le téléphone, sans nouvel appairage ; MCP compatible à promouvoir avant APK après accords distincts.

## 0.16.6 — rapprochements et cohérence d’interface (Go du 02/01/2027)

- Rapprochement rétroactif explicite d’une opération réalisée avant la création d’une pochette avec sa première échéance pertinente ; préserver l’historique, les périodes et éviter le double comptage. Pas de transfert prévisionnel récurrent dans ce lot (écarté par le propriétaire).
- Propositions MCP de modifications d’échéancier, avec confirmation locale explicite et protection des échéances déjà réglées.
- Rétablir le calcul de budget et rythme dans l’instantané lorsque la date de solde fiable précède le jour budgétaire ; distinguer la date de solde de la date de partage et l’absence de données.
- Transition de page fluide sans fondu des ombres ni position intermédiaire observable ; stabiliser le contenu avant l’animation et respecter la réduction de mouvement.
- Réorganisation de pochettes : en-tête fixe, liste seule défilante, glisser-déposer local et sauvegarde unique à la fermeture. Pas de bouton Terminé ; fermeture commune par poignée supérieure, appui extérieur et retour Android, distincte des poignées de ligne. Contrat transversal testé pour les panneaux.

## Automatisations ultérieures (non Go)

- Étudier la publication sur événement Android en arrière-plan au-delà des événements au premier plan du candidat 0.16.0 ; quotas, autorisation opt-in et visibilité des échecs, sans promettre de temps réel.
- Synchronisation bancaire à l’arrivée d’une notification d’une banque sélectionnée : chantier distinct de 0.16.4. Permission Android explicite, filtrage local par application bancaire sans stockage ni envoi du texte, regroupement des événements et cooldown par compte, import AIS existant rendu indépendant de l’interface, contrôle des écritures concurrentes et actualisation locale après succès. Pas de garantie temps réel ; validation de sécurité et parcours de fond nécessaires avant développement.
- Étendre éventuellement les lots à d’autres types de modifications, après validation du classement en lot et étude des dépendances entre actions.
- Alertes utiles : écart de tarif, prélèvement inattendu, dérive du budget ou mauvais classement. Pas de notification répétitive.
- Aucun simulateur MCP supplémentaire, aucune écriture bancaire. Les services bancaires restent en lecture, et Alfred conserve les calculs financiers déterministes.

Conception à valider avant développement ; ne pas confondre cette piste avec une fonction livrée.

## Après la 0.16 — autonomie progressive (prospectif)

Étudier les permissions locales granulaires et révocables (lecture, actions autorisées, demandes à confirmer), journal des décisions et des résultats, pause immédiate. Un widget Android de supervision (état, demandes à valider et alertes pertinentes) plutôt qu'une simple barre de raccourcis ; éviter l'exposition des montants sensibles. Tester les modes sans données ou connexion, l'intégrité, le refus, la reprise et la révocation. Aucune commande libre ; les deux formats du widget Donut existant restent indépendants.

Ne pas figer encore les détails d'UX ni des permissions ; proposer un lot et obtenir l'accord avant de coder. Pour l'étude d'architecture IA antérieure (avant v2), voir [archive](historique.md).
