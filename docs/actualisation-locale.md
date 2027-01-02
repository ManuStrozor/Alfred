# Actualisation locale — matrice des mutations

> **0.13.16** : les anciennes copies de test ne participent plus à `refreshLocalBudget`. Le snapshot comprend les données, préférences et jour, et n’effectue aucune lecture des copies historiques. Table et tests de migration conservés. [Audit](https://github.com/ManuStrozor/Alfred/blob/8490b4ace227f2c2f541309854e3405539543b5a/docs/audit-01316.md).


**Sources** : [localRefresh.ts](../mobile/src/data/localRefresh.ts), [JalonDeux.tsx](../mobile/JalonDeux.tsx) (entrée Android `jalon2.js`), [LiveBankPanel.tsx](../mobile/LiveBankPanel.tsx). Les écritures et les lectures locales bancaires partagent une même file ordonnée `LocalBudgetLifecycle`. Chaque mutation publiée recharge les échéances, données et préférences, dans un **seul instantané** (jour civil Paris, données, préférences). Les dérivés lisent ce même état ; aucun écran ne conserve un solde calculé à la main. Le calcul du portefeuille de l'accueil est mémorisé par instantané ; le portefeuille mensuel réutilise le portefeuille déjà calculé.

## Matrice mutation → conséquences

| Action | Actualisé automatiquement | Invariant / contrôle |
|---|---|---|
| Compte/livret : import, renommer, type, supprimer (manuels hérités seulement) | Liste, sélecteur, solde, épargne séparée, disponible, météo, analyse, prévisionnel | Cascade ciblée, autres comptes et banque intacts. Compte supprimé ne se réimporte pas sans réactivation. Renommer/typer ne réécrit pas les champs du compte devenus plus récents. |
| Compte inclus/exclu ; masqué/visible ; doublon livret | Budget, répartition, analyse agrégée, projection ; visibilité accueil distincte | Masquer ne retire pas du budget ; épargne réelle hors budget mensuel. |
| Saisie locale, modification/suppression, virement noté | Solde, réserves, opérations, météo, analyse, projections, intérêts livret | Mouvements comptabilisés une seule fois ; saisie réelle bancaire non modifiable. |
| Création/édition/suppression de pochette ou objectif, montant, date, fréquence, règle, icône/couleur | Progression, fonds réservés et disponible, donut, météo, sélection, estimation et projection | Aucun transfert ou débit bancaire ; réserve non consommée libérée à la suppression, opération réelle conservée. |
| Association/dissociation d'une dépense à sa pochette ; règle budgétaire de l'opération | Progression et classement de l'opération, reste hors pochettes, donut du cycle, analyse des dépenses | Le solde bancaire reste celui du fournisseur ; règle opération distincte de règle pochette (répartition de l'accueil = réserves restantes + dépenses du cycle de paie courant, analyse = dépenses du mois choisi). |
| Ignorer/réintégrer, ajouter/supprimer filtre personnalisé, valider une observation à vérifier | Liste principale/ignorée, progressions, analyse, budget, revue | Les écritures ne sont pas détruites sur la banque ; pas de doublon ni de seconde déduction du solde communiqué. |
| Paie moyenne, compte de paie, association d'un crédit, jour habituel | Mois budgétaire, météo, horizon futur, date d'objectif, écart annuel, aperçu prochaine paie | Prévisions seulement ; solde réel et cumul annuel ne changent pas en l'absence de confirmation de paie. Période déjà confirmée respectée. |
| Confirmer/annuler paie, échéance hebdo/annuelle, changement date civil | Réserves/progressions, disponible, météo, projection | Ouverture calendrier idempotente ; pas de paie inventée ni de renouvellement mensuel automatique non confirmé. Ancien formulaire daté de la veille ne s'exécute pas silencieusement. |
| Prévision ajouter/éditer/supprimer/arrêter, rapprocher/dissocier | Prévisionnel, analyse des opérations réelles, rythme météo si concerné | Réel inchangé ; occurrence rapprochée n'est pas ajoutée deux fois au futur. |
| Objectif €/jour ; horizon ; préférence thème/masquage/nb opérations | Météo/autonomie, prévisionnel, apparence/navigation | Objectif n'est pas une dépense ; préférences fusionnées, sans écrasement du reste. |
| Estimer, taux livret et versement simulé | Simulation immédiate avec dernier état (y compris changement de compte, pochette, date) | Aucun enregistrement de la simulation. Taux écrit uniquement à la confirmation. |
| Import courant, historique, revue ; connexion/révocation | Données locales après commit, toutes vues même si l'utilisateur navigue pendant la lecture. État de connexion propre au panneau | Réponse bancaire datée n'est pas refusée à cause d'un changement de jour ou d'une écriture locale en cours. Historique ne modifie pas le dernier instantané de solde. Revue sans nouvelle requête. |
| Reprise de l'app, échéance, passage jour/mois | Instantané local, analyse/opérations suivent le mois courant par défaut ; filtre historique choisi explicitement conservé ; filtre de pochette supprimée libéré | Rafraîchissement local automatique, pas de polling bancaire. Le pull reste exclusivement une demande bancaire, cooldown 5 min par compte inchangé. |

## Concurrence et échecs
- Une sauvegarde de formulaire capturée hier est refusée **avant** écriture, avec instantané actuel ; l'utilisateur vérifie la nouvelle journée. Un relevé horodaté par la banque peut entrer dans la file après une autre écriture ; son propre contrat/date est validé par le repository.
- Les accès SQLite du panneau bancaire (cooldown, watermark, compte supprimé, diagnostic) passent par la file mais ne relancent ni actualisation bancaire ni publication inutile. La requête HTTP reste hors file.
- Même si la deuxième étape d'une action échoue, l'état réellement persisté est relu. Si une écriture réussit mais le rechargement échoue, ne pas rejouer l'écriture : alerte et nouvelle actualisation locale automatique (au plus prochain passage timer actif, ou reprise).
- Le calendrier utilise Europe/Paris comme le Worker ; lecture post-action et ouverture/reprise locale. Timer 15 s, uniquement si jour différent ou actualisation locale à reprendre. Aucune base renommée, aucune migration destructrice, Worker inchangé.

## Validation
[local-lifecycle.test.mjs](../mobile/tests/local-lifecycle.test.mjs) rejoue les parcours sur le repository SQLite réel (données entièrement fictives), compare l'instantané publié avec la base, vérifie budget/donut/météo/analyse/prévisions et garde-fous. Les tests existants de domaine, réconciliation, filtres, provisions, transferts, livrets et gestes complètent les cas. Test d'intégration de l'entrée Android vérifie le branchement des actions au cycle unique. Aucune banque réelle interrogée ; la fluidité visuelle et les gestes sur le téléphone demeurent à valider après installation.

### Extension 0.12.3
Les choix de période du jour de paie et les modifications de catégorie/règle/pochette utilisent le même cycle de sauvegarde et de publication d'instantané. Les règles de rapprochement sont appliquées aux nouveaux BOOK au sein de l'import SQLite et les PDNG vérifiées participent à la projection/classification, sans réécriture rétroactive ; relecture réseau, mise à jour ou redémarrage ne réappliquent pas une règle aux lignes déjà importées. Les catégories distinctes apparaissent immédiatement dans Opérations, Analyse et le détail du donut. La revue d'ambiguïtés est dans le menu Rapprochements et n'exige aucune nouvelle lecture bancaire.

### 0.12.4
Les préférences rythme et compte principal utilisent la même mutation locale, sans recalcul des soldes ni appel bancaire. Le détail du donut et les sous-titres des comptes/pochettes dérivent de l’instantané publié. La liste Tâches est retirée du parcours actif sans supprimer les échéances et alertes de chaque secteur.


### Demandes ChatGPT
Les actions locales confirmées sont exécutées dans la même file et recalculées ; l'accusé de réception ne publie pas directement l'instantané distant. Un accusé confirmé peut déclencher une actualisation séparée au premier plan si le propriétaire l'a autorisée explicitement. Voir [contrat](chatgpt.md). Les règles de reprise SQLite sont dans [Données](donnees.md#reprise-sqlite).

### Exécution locale en arrière-plan (0.16.16)
Un planificateur WorkManager natif déclenche le même ReactHost (tâche JS sans ouverture d’écran), un circuit de travail par fonction ; la file locale est commune au premier plan et à la tâche et un bail natif protège les opérations entre contextes React recréés. Aucune libération forcée d’une écriture encore en cours lors d’un timeout. Les actions bancaires concurrentes partagent une file réseau ; les mutations et publications utilisent une lecture fraîche et une sérialisation des accès. Après mutation, widget et rappels sont suspendus puis republiés sur une lecture cohérente ou invalidés en cas d’échec ; l’interface ouverte invalide ses anciennes projections. Une fin WorkManager ou l’absence de tâche n’atteste pas une publication ou une lecture réussie. [Tests](../mobile/tests/background-runtime-01616.test.mjs).
