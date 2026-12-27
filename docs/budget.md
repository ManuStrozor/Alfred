# Budget — reste à vivre, paie, météo, pochettes

**Sources :** [reservation.ts](../mobile/src/data/reservation.ts), [dailyBudget.ts](../mobile/src/data/dailyBudget.ts), [envelopes.ts](../mobile/src/data/envelopes.ts), [monthly.ts](../mobile/src/data/monthly.ts), [provisions.ts](../mobile/src/data/provisions.ts), [calendarPeriods.ts](../mobile/src/data/calendarPeriods.ts), [goals.ts](../mobile/src/data/goals.ts), [budgetDistribution.ts](../mobile/src/data/budgetDistribution.ts), [parity.ts](../mobile/src/data/parity.ts), [expenseEstimate.ts](../mobile/src/data/expenseEstimate.ts).

## Calcul
- `reservationView` : réel = référence bancaire indépendante si présente ; sinon `balanceAt(toForecastInput(...))`. Réservé = somme des restes positifs de pochettes **plus** provisions futures protégées. Disponible = réel − réservé, peut être négatif. Une provision n'est ni un virement ni une dépense bancaire.
- `monthlyBudgetPortfolio` exclut épargne réelle et comptes explicitement exclus du budget ; distinguer visibilité sur accueil et inclusion dans somme. Les montants/allocations sont en centimes. Ne pas déduire une seconde fois une opération déjà reflétée dans solde.
- `budgetCycle`, `dailyBudget`, `budgetMonthLabel` : cycle de paie confirmé ou estimé selon salaire/jour configuré ; affichage du mois financé (paie du 24 décembre pour janvier, par exemple), météo fondée sur ratio du reste à vivre / jours restants sur rythme initial (salaire lié ou estimé moins provisions planifiées + flux prévus, divisé par jours du cycle), objectif quotidien distinct et facultatif (runway : disponible positif / objectif). Pas de météo positive inventée sans référence exploitable. `suggestedSalaryCredit` exige libellé de salaire ou identique à paie précédemment liée, proximité de montant (±15 %), 45 derniers jours ; preuve de paie anticipée dans les 10 jours précédant échéance, sans associer automatiquement le crédit. En absence de jour plausible, fallback calendrier signalé et non paie fictive.
- Paie importée déjà créditée : `associateSalaryCredit` associe l'opération réelle à la configuration et au jour de paie ; aucun crédit fictif en plus. Le renouvellement est confirmé, non déclenché arbitrairement par un jour par défaut. `planMonthly` et `confirmSalaryPeriod` assurent le snapshot idempotent.
- `refreshLocalBudget` ([localRefresh.ts](../mobile/src/data/localRefresh.ts)) applique les échéances calendrier locales, charge données/préférences, indépendamment de la banque. Ouverture/reprise/changement de jour au premier plan ; échéance locale `dueOpenings` crée le dernier jalon dû uniquement s'il n'existe pas déjà. Timer 15 s pour changement de jour ; aucune interrogation bancaire de fond. Les dépenses présentes le jour d'une paie confirmée (snapshot `previousToday`) restent dans la période précédente ; ouverture calendaire à minuit, confirmation de paie du même jour prioritaire.

0.10.0 : après toute action la même vue est actualisée, échéances incluses, sans réseau. Les prévisions futures et dates estimées d’objectifs utilisent le jour habituel configuré quand disponible ; confirmation de paie et sommes véritablement provisionnées restent distinctes. Voir [matrice](actualisation-locale.md).

## Pochettes
| Fréquence | Règle |
|---|---|
| Ponctuel | montant virtuel réservé sans réinitialisation mensuelle implicite |
| Mensuel | montant renouvelé à la paie confirmée, non accumulation automatique des budgets successifs |
| Hebdomadaire | jour W0…W6, échéances et semaines à protéger jusqu'à la prochaine paie ; seule part courante consommable |
| Annuel | date `Amm-jj` (ex. A02-29, helper `annualRule`), échéance anniversaire, provision mensuelle par paie (1/12 en centimes, reliquat de division réparti entre les mois), cumul virtuel protégé ; écart prévisionnel à l'objectif affiché, pas de paies historiques ni de réserve intégrale inventées |
| Objectif épargne | cible + réserve actuelle + éventuelle contribution par paie, cumul jusqu'à cible |

`envelopeFigures` calcule funded/spent/left ; `protectedFuture`, `annualOutlook`, `weeklyDates` protègent échéances ; `saveEnvelope`, `saveGoal` valident et écrivent. Les règles calendaires sont dans [domain/calendar.ts](../mobile/src/domain/calendar.ts) (29 fév → 28 hors bissextile). Une insuffisance de disponible doit être signalée, pas nécessairement empêcher la saisie.

## Classification et projection
`budgetDistribution` agrège catégories Besoins, Envies, Épargne, Dette, À classer si nécessaire, Reste ; une opération et sa pochette ne doivent pas être comptées deux fois. `estimatePurchase` simule sans écrire. `monthlyAnalysis`, `portfolioOutlook`, `remainingCashflows` séparent réel, prévisions et occurrences rapprochées ; horizon UI 1–24 mois. Les prévisions déjà rapprochées ne doivent pas doubler les opérations réelles. Comptes d'épargne réels traités à part.


### En attente (0.11.0)
Une opération PDNG n'est pas une dépense/revenu confirmé et ne consomme pas la provision. Le solde disponible ITAV/CLAV peut déjà retenir l'autorisation ; ne pas la déduire une seconde fois. Avec un solde comptabilisé ITBD/CLBD, le montant provisoire est visible mais pas anticipé dans ce solde, signalé dans le relevé. Pour XPCD/OTHR, aucune hypothèse de liquidité ou de débit ajouté. Le passage réel à BOOK déclenche classement, rapprochement et consommation habituels. Le reste à vivre conserve son modèle existant.

## Tests
[salary-budget.test.mjs](../mobile/tests/salary-budget.test.mjs), [monthly.test.mjs](../mobile/tests/monthly.test.mjs), [provisions.test.mjs](../mobile/tests/provisions.test.mjs), [calendar.test.mjs](../mobile/tests/calendar.test.mjs), [goals.test.mjs](../mobile/tests/goals.test.mjs), [envelopes.test.mjs](../mobile/tests/envelopes.test.mjs), [daily-budget.test.mjs](../mobile/tests/daily-budget.test.mjs), [budget-distribution.test.mjs](../mobile/tests/budget-distribution.test.mjs), [expense-estimate.test.mjs](../mobile/tests/expense-estimate.test.mjs), [parity.test.mjs](../mobile/tests/parity.test.mjs). Rejouer : changement de jour sans réseau, paie avancée, double confirmation, échéance hebdo/annuelle et simulation sans mutation.
