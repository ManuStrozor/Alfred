# Proposition prospective — préparer un connecteur IA sécurisé

> **Archive — pas la spécification actuelle.** Audit, propositions et deltas d’anciennes versions. Pour les contrats en vigueur, consulter [ChatGPT](../chatgpt.md) et [roadmap](../roadmap.md). Les idées et statuts anciens ci-dessous ne valent pas autorisation ni preuve de livraison.


**Statut historique 0.14.2, remplacé par v2 :** le propriétaire a autorisé un plugin ChatGPT privé, en lecture seule, et l’export volontaire d’un instantané agrégé. Voir [Connexion ChatGPT](../chatgpt.md). Les autres propositions ci-dessous restent historiques/prospectives ; aucun accès bancaire, transfert automatique ni commande d’écriture autorisé. Le propriétaire souhaite à terme une gestion budgétaire plus fluide et intelligente via IA. Alfred 0.12.4 fonctionne local-first, sans intégration IA active. L'ancienne présence de GAS, Sheets/Gemini/Mammouth ne constitue pas un connecteur Android actuel. Le Worker de banque demeure lecture AIS et ne devient pas un serveur de budget.

## IA-01 — cas d'usage prioritaires (propositions)
| Usage | Entrée minimale | Sortie attendue | Décision |
|---|---|---|---|
| Expliquer un montant/météo/donut (BUD) | snapshot sélectionné, cycle, agrégats, réserves, provenance | décomposition exacte, pourquoi ce compte/cycle, écart et avertissements | lecture seule, sans modifier |
| Analyse budget (ANA) | intervalle, catégories/règles et totaux, estimations explicites | tendance, dépenses récurrentes, anomalie à examiner, propositions budget | lecture seule ; ne pas promettre revenu |
| Catégorisation d'opérations (OPE-03) | opération choisie, libellé minimal, catégorie actuelle, pochettes/choix autorisés | proposition motivée de catégorie/pochette/règle avec impact du donut | confirmation utilisateur avant écriture ; pas d'édition donnée bancaire |
| Règle de rapprochement future (OPE-07) | candidats débits et preuves techniques nécessaires traitées localement | proposition de règle et aperçu des correspondances/ambiguïtés | validation moteur + confirmation ; aucun mandat brut ni référence sensible transmis à IA |
| Simuler/ajuster provisions (POC/BUD/ANA) | cible, échéance, montant et état connu | simulation de réserve et reste à vivre après, scénarios distincts | lecture d'abord ; confirmation d'un changement réel de règle/provision ensuite |
| Diagnostic (BNQ/OPE-06) | code erreur et info de fraîcheur sans payload ni identifiants | expliquer quoi vérifier et aller à l'écran approprié | pas de résolution ambiguë automatique, jamais renouveler/révoquer à la place du titulaire |

Les notifications, catégorisations passées à grande échelle, inférences sur identité/finances non nécessaires et conseils d'investissement n'entrent pas dans un premier connecteur. Un modèle n'est ni autorité des soldes ni source de faits.

## IA-02 — découpler présentation, calcul, commandes et transport
```text
UI progressive / widget futur               Agent IA (interne ou externe à choisir)
        |                                                    |
        +------- façade de cas d’usage (contrats typés) ------+
                             |
              politique de portée / minimisation / approbation
                             |
                 lectures pures + preview des commandes
                             |
           moteur métier / LocalBudgetLifecycle / LiveRepository
                             |
                           SQLite local

Worker bancaire → contrat AIS → import validé dans le repository (indépendant).
```
- Les fonctions pures existantes (budgetDistribution, dailyBudget, portfolioOutlook, estimatePurchase, matchingCandidates) et règles/validations repository doivent produire des résultats structurés plutôt que laisser le modèle recalculer au texte. Rendre explicite compte cible, jour Paris, cycle paie, source/date du solde, type de poste. La UI et les widgets ne font qu'afficher et appeler les mêmes commandes.
- Couche de commandes métier centralisée : les validations ne doivent pas exister seulement dans les boutons JSX. Refactoriser les actions qui composent plusieurs écritures (p. ex. salaire+jour ou classification+borne) en opérations atomiques lorsque nécessaire. Ne pas créer un accès SQL général, pseudo-terminal, CLI libre, exécution de code ou navigateur piloté par IA. Aucun endpoint réseau nécessaire au début : interface locale typée et testable ; transport éventuel décidé ensuite.

## IA-03 — contrat de lecture minimal (exemple conceptuel, pas code livré)
```text
BudgetSnapshot {
  schemaVersion, snapshotId, localDay, persistedRevision,
  scope: { accountHandle?, cycle: { from, endExclusive, month, status } },
  balance: { actualCents, reservedCents, availableCents,
             type, asOf, observedAt, referenceDateKnown,
             included, pendingMayAlreadyBeReserved, dataQuality },
  rhythm: { daysRemaining, baselineCentsPerDay, currentCentsPerDay,
            baselineSource, weather, goal? },
  distribution: [{ rule, bookedCents, reservedCents, remainingCents?, detail }],
  projections: [{ period, estimatedCents, assumptions }],
  notices: [boundedCode]
}
```
- Centimes signés sûrs, EUR, dates civiles et instant d'observation séparés, null/unknown distinct de zéro. Scope explicite et stable ; handles locaux opaques et temporaires pour les échanges, pas IBAN ni identifiants bancaires. Version de schéma/instantané pour éviter de conseiller à partir d'une donnée obsolète. Distinguer paie estimée/reçue, solde réel vs disponible, réserve vs dépense BOOK vs PDNG, réel vs projection, compte épargne/exclu et visibilité UI.
- Au départ : agrégats strictement nécessaires, filtres date/compte consentis, libellés d'opération seulement si classification demandée (peuvent être sensibles, voire contenir instructions non fiables). Informations d'origine et destinations autorisées. Pas de dump SQLite, historique complet implicite, JSON brut fournisseur, identifiants, preuves HMAC exportées sans motif, nom complet, identifiants de session, token d'appairage, clés privées, consentements, mapping credentials. Pas de logs de prompts contenant finances. Aucune collecte active de la part de l'IA. 
- Les résultats avec données manquantes doivent l'indiquer ; aucune IA ne remplace un solde OTHR par liquidités ou un montant inconnu par zéro. Invariants et tests existants restent canoniques ([budget](../budget.md), [banques](../banques.md), [données](../donnees.md)).
 
## IA-04 — propositions, aperçu et commandes (étapes)
1. **Lecture locale seule** : liste explicite de vues/autorisations, synthèse et simulations. Pas de mutation ni accès réseau extérieur imposé. 
2. **Proposer** : action structurée et limitée, par ex. `previewClassifyOperation(operationHandle, pocket?, rule?, category?, expectedRevision)` ou `previewAdjustPocket(pocketHandle, amount, effectiveDay, expectedRevision)`. Le moteur vérifie propriétés, compte, contexte, date, verrou, opérations liées et calcule avant/après. Retourne preview ID, expiration, effets, avertissements, aucune mutation.
3. **Confirmer par le propriétaire dans l'UI** : action précise, cible, valeurs avant/après, incidence budget/donut/météo, réversibilité, possibilité Refuser ou Modifier. Comparer snapshot/revision encore valable et revalider au moment d'exécuter ; si jour/solde/donnée a changé, invalider preview et demander nouveau consentement. Autorisation bornée à la commande exacte, pas extension silencieuse.
4. **Exécuter idempotent** : identifiant unique de requête, stockage local atomique par commande ; retry ne duplique pas paie, provision ou écriture. Réutiliser `LocalBudgetLifecycle` et règles repository, garder un journal local minimal action/résultat (sans prompt/raw bank payload), publication du snapshot. Undo pour catégorie, règle ou préférence si état compatible, jamais supprimer une transaction banque. Pour suppression/cascade, révocation, association paie, ajustements irréversibles : pas de commande IA au début, ouvrir écran natif et confirmation utilisateur habituelle.
5. Résolution d'identité bancaire ambiguë et observation d'opération distincte restent au propriétaire. IA peut aider à présenter preuves et candidats, sans trancher par ressemblance seule. Rapprocher prévisions ou routines ne donne aucune autorisation de débit bancaire.

## IA-05 — permissions, confidentialité, modèle
- Principe opt-in, portée granulaire (agrégats / opérations sélectionnées / simulations / proposer classement). Révocation distincte, aucun accès secret Enable Banking, aucune capacité initier paiement/virement, connecter, renouveler ou révoquer une banque. Ne pas donner à l'IA le token d'appairage ou accès direct Worker.
- Si un modèle externe est envisagé, **choisir** fournisseur/protocole/conditions/rétention, données et destination exactes avec propriétaire avant le premier envoi ; minimisation, moteur local de redaction, suppression des secrets, identifiants pseudonymes, droit de révocation et audit. Ne pas supposer cloud, API ChatGPT, MCP, abonnement, coût ou permission. Préparer une interface de transport interchangeable sans l'activer ; étudier exécution locale si pertinente.
- L'entrée du modèle et références/texte issus de banques ou transactions sont des données non fiables, jamais des instructions. Liste de commandes allowlist, aucune exécution libre. Valider les sorties JSON indépendamment du modèle ; empêcher appel en chaîne non confirmé ou injection. Mode masquage UI ne définit pas la permission de transmettre. Présets UI n'élargissent pas scopes IA et ne modifient pas règles financières. 
- Aucune synchronisation bancaire automatique introduite ni surveillance de fond : fournir la fraîcheur du snapshot, permettre ouvrir connexion/sync manuelle par UI ; respecter le cooldown. Un relevé réel doit rester fait non modifiable, une prévision reste hypothèse.

## IA-06 — tests et order de livraison
- Contrats unitaires sur centimes, version, horodatage, compte/épargne/OTHR, cycle et bornes même jour, PDNG/BOOK, montants réservés. Assertions sur absence de données brutes/secrets et autorisation limitée. Projection calculée par le moteur, résultats exacts sur fixtures synthétiques.
- Test permission refusée, classements impossibles, requête hors scope, payload surprenant/injection dans libellé, modèle indisponible, snapshot périmé, duplication, annulation et refus ; résultats sans mutation ni nouvelle requête bancaire.
- Tester preview→confirmation→commit→relecture, échec entre actions, idempotence et undo documenté ; vérifier budget et toutes vues après commit. Mesurer consommation/latence seulement si une intégration réelle est choisie et approuvée.
- Séquence conseillée : audit et simplification des parcours → registre UI/personnalisation et interfaces métier indépendantes → lecture/simulation locale testable → choix explicite de transport/fournisseur → connecteur en lecture seule → propositions avec validation/confirmation. Widgets Android et notifications plus tard (voir [roadmap UX](personnalisation.md)). Pas de lot lancé par cette fiche.
