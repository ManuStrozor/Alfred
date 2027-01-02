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

## 0.16.7 — simplification technique (Go développement du 02/01/2027)

Fusionner le Worker relais `alfred-mcp-relay` dans le Worker `alfred-mcp` pour n’avoir qu’un service MCP Cloudflare : réception des publications chiffrées, stockage persistant du dernier instantané et des propositions/reçus, contrôle d’accès OAuth et déchiffrement uniquement à la lecture autorisée. Garder les circuits bancaires et ChatGPT séparés ; conserver le Site privé comme passerelle de compatibilité pour l’offre Plus/Android. Cette fusion élimine une frontière d’isolation du stockage mais conserve le chiffrement au repos, les scopes, l’autorisation/refus sur Android et la révocation. Préférer une migration simple : le propriétaire accepte de réautoriser ChatGPT et de republier l’instantané, ainsi que la perte de l’ancien instantané distant si nécessaire. Ne jamais effacer les données SQLite locales. Préserver les données/sessions bancaires si possible ; ne pas assimiler cette permission de repartir de zéro côté MCP à une suppression du registre bancaire ou à une déconnexion bancaire sans besoin. Résoudre ou refuser les propositions en cours avant une éventuelle réinitialisation, vérifier les connexions et l’intégrité des propositions/reçus avant retrait de l’ancien service ; aucune suppression ni bascule avant validation explicite. La topologie actuelle à trois Workers reste en production jusqu’à un Go distinct et une migration validée.

**Nommage cible :** `alfred-bank` pour le Worker bancaire (actuellement `alfred`), `alfred-mcp` inchangé ; supprimer `alfred-mcp-relay` uniquement après validation de la fusion. Le renommage bancaire est une migration distincte de l'URL/API, du callback Enable Banking, de l’association Android et de l'état persistant BankOwner : tester la continuité des sessions/imports, ne pas recréer les autorisations sans nécessité ni retirer l'ancien endpoint tant que les clients existants en dépendent.

En parallèle, vérifier et enrichir au besoin les instantanés afin de permettre des analyses approfondies : couvrir les entrées réellement nécessaires, la fraîcheur, les valeurs inconnues et les limites de l'historique, sans élargir le partage consenti ni exporter de références sensibles. Le candidat corrige la date du budget/rythme incluse dans l'instantané, l'inclusion explicite des liquidités de nature OTHR et les fragments des cycles dans la période d'historique autorisée. Pas de nouvelle API ni de données bancaires supplémentaires. Les nouveaux outils d'échéanciers restent distincts et non autorisés dans ce chantier, sauf Go ultérieur. Aucun travail visuel du prochain lot n'est lancé sans aperçu validé. Procédure de bascule : [fusion MCP](../chatgpt-mcp/RELAY-MERGE.md), [renommage bancaire](../bank-worker/migration/RENOMMAGE-ALFRED-BANK.md), [Site privé](../chatgpt-mcp/sites-bridge/README.md).

## Prochain lot — demandes recueillies, aucun Go de développement

- Calendrier : même rendu pour toutes les échéances, récapitulatif du jour en une seule somme nette (entrées moins sorties), sans libellé et signe moins uniquement si négatif ; couleur de texte normale selon thème. Harmoniser aussi le rendu des montants des lignes, sans distinction visuelle arbitraire selon leur origine. Règle de présentation uniquement, sans mutation des montants métier.
- Budget : permettre de consulter la décomposition du reste disponible en touchant le montant.
- À cadrer : accès à la gestion des revenus/dépenses prévus depuis la carte Échéances (ne pas ajouter de bouton concurrent au Retour/Menu dans la barre supérieure) ; clarifier la distinction entre comptes locaux Alfred et connexions bancaires ; rendre les avertissements bancaires directement actionnables.
- Pistes d'audit non validées : filtre « Non classées », aperçu d'impact d'une pochette, meilleure présentation du classement automatique. La limitation de données Trade Republic est documentée par Enable Banking ; ne pas inventer d'opération ou de libellé et ne pas changer son import sans nouvelle preuve.
- Préparation de toute modification visuelle selon la [procédure de livraison](livraison.md#critères-avant-livraison) : maquette à valider avant implémentation. Corrections non visuelles regroupées, Go global et autorisations de livraison distinctes conservés.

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
