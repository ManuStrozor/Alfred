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

## Prochain lot — demandes recueillies, aucun Go de développement

- Calendrier : même rendu pour toutes les échéances, récapitulatif du jour en une seule somme nette (entrées moins sorties), sans libellé et signe moins uniquement si négatif ; couleur de texte normale selon thème. Harmoniser aussi le rendu des montants des lignes, sans distinction visuelle arbitraire selon leur origine. Règle de présentation uniquement, sans mutation des montants métier.
- Budget : permettre de consulter la décomposition du reste disponible en touchant le montant.
- À cadrer — rythme budgétaire : choix par compte entre le reste disponible du compte (par défaut) et le reste d’une pochette sélectionnée. Ne pas modifier le solde, les réserves ni le calcul du reste disponible du compte. Définir la période de référence et le rythme initial cohérents avec la pochette, ainsi que le comportement si elle n’est plus disponible ; aperçu visuel à valider avant développement.
- Rythme et confort : raccourcir fortement le texte explicatif de la page, une phrase claire par indicateur, sans redondance. Proposition : « Rythme : compare votre marge actuelle à celle du début du cycle. Confort : indique votre marge disponible par jour. » Texte et rendu à valider avec les aperçus ; pas de modification des calculs par ce changement.
- Connexions bancaires : dans le panneau « Ajouter une banque », afficher les résultats de recherche sous forme de grille de logos cliquables, plusieurs banques par ligne, sans libellé visible ; afficher tous les résultats correspondants dans une grille défilante, sans plafond arbitraire ; conserver le nom accessible aux lecteurs d’écran. Maquette à valider avant implémentation.
- À cadrer : accès à la gestion des revenus/dépenses prévus depuis la carte Échéances (ne pas ajouter de bouton concurrent au Retour/Menu dans la barre supérieure) ; rendre les avertissements bancaires directement actionnables.
- Comptes et connexions bancaires : les regrouper sur une seule page accessible depuis le menu, en deux sections distinctes (comptes locaux Alfred et connexions bancaires externes) ; retirer la carte « Mes comptes » de la page principale. Prévoir un aperçu avant développement ; ne pas supprimer de données ni de fonctionnalités.
- Règles automatiques : remplacer la page « Règles et vérifications » du menu par « Règles automatiques », qui regroupe « Classement automatique » et « Déplacements internes » en deux sections distinctes ; préserver les réglages et comportements existants.
- Vérifications bancaires : retirer l’entrée technique « Identité bancaire : opérations à vérifier » du menu. Rendre l’avertissement du relevé directement actionnable vers un panneau commun de vérification ; présenter les cas réellement ambigus avec les choix « Nouvelle opération » ou « Déjà enregistrée » et les candidats compatibles. Préserver la protection anti-doublons, les observations incomplètes, les décisions réversibles et les règles d’import ; ne pas inventer d’identité. Aperçu à valider avant développement.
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
