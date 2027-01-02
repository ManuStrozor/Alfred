# Données — stockage, migrations, intégrité

> Les préférences d'affichage du `uiProfile` se limitent à thème, masquage, libellés, nombre de récentes, mouvements réduits et ombres optionnelles ; les anciens choix de mise en page sont ignorés et ne sont plus réécrits. Données bancaires, table des copies anciennes, comptes manuels existants, clés inconnues et migrations conservés. [Audit](https://github.com/ManuStrozor/Alfred/blob/8490b4ace227f2c2f541309854e3405539543b5a/docs/audit-01316.md).


**Sources canoniques :** [schema.ts](../mobile/src/data/schema.ts), [repositories.ts](../mobile/src/data/repositories.ts), [sqliteRepository.ts](../mobile/src/data/sqliteRepository.ts), [liveBank.ts](../mobile/src/data/liveBank.ts).

Les mutations UI et accès bancaires locaux passent par `LocalBudgetLifecycle` ; publication atomique d’un instantané cohérent (données, préférences et jour) après chaque action, voir [matrice](actualisation-locale.md). En cas d’échec de relecture après écriture, seule la relecture est retentée.

## Source de vérité
`openLiveRepository()` ouvre `alfred-jalon1.db` via Expo SQLite et appelle `enableLive()`. Ne jamais renommer le fichier dans une mise à jour. Le stockage des préférences est local (`app_preferences`, JSON via get/setPreferencesJson). Distinct de SecureStore (appairage/retour de consentement). Les répertoires et helpers tests ne doivent jamais être confondus avec cette base réellement installée.

| Tables de base | Fonction |
|---|---|
| accounts, savings_rules | comptes, solde initial/date, classement, règles de livret |
| pockets, pocket_allocations, pocket_assignments | budgets/fonds virtuels, montants, liens des opérations |
| transactions, transfers | opérations, écritures de virement compté sur deux comptes |
| recurring_forecasts | prévisions et rapprochements |
| bank_connections, bank_account_links | abstraction initiale de connexion |
| app_preferences, envelope_periods, salary_setup, calendar_openings | état UI, snapshots de renouvellement, compte/seuil de paie, échéances |

`MIGRATIONS` ordonne V1 à V13. V13 ajoute la colonne nullable `pockets.commitment_json` : activation, cadence civile, tarifs, fin et héritage local ; une ancienne ligne NULL conserve exactement sa logique. Pas de recalcul rétroactif des provisions. V11 ajoute la règle budgétaire de prévision, V12 désactive l'alimentation automatique future des objectifs à la paie en conservant le passé. V2 rattache pochettes/paie ; V3 préférences ; V4/V5 fréquence, budget brut, snapshots ; V6 salaire ; V7/V8 calendrier et héritage annuel ; V9 index virements ; V10 exclusion budget. Respecter les migrations installées : append de version, pas de réécriture destructrice. `enableLive` crée les extensions de banque et migre l'ancienne table de référence de solde vers OTHR puis ITBD/CLBD, en transaction et sans perdre le marqueur de date OTHR.

## Tables bancaires locales (préfixe mb_)
- `mb_watermark` : début de suivi et dernière date de lecture valide ; `mb_available_balance` : instantané indépendant, type/date/heure et date OTHR connue ou non.
- `mb_reconcile_state` : observations ambiguës, occurrences/alias et décisions locales par compte ; cascade avec le compte. Une empreinte candidate n'est pas une identité bancaire.
- `mb_history_only` : opérations historiques hors horizon comptable ; `mb_reference_gap` : période incomplète à reprendre ; colonne additive `observation_gap` (0.9.7), compteurs de normalisation sans donnée brute ; `mb_bank_sync_rate` : dernier essai par clé.
- `mb_transaction_metadata`, `mb_pocket_movement_rules`, `mb_pocket_movements`, `mb_custom_movement_rules`, `mb_custom_movement_marks` : classification réversible ; opérations masquées rendues séparément dans `bankInternalMovements`, jamais détruites.
- `mb_removed_accounts` : empêche une résynchronisation automatique de recréer un compte supprimé ; `mb_test_copies` : table héritée conservée pour compatibilité, hors calcul et hors parcours actif.

## Invariants d'écriture
- Identifiants textes locaux, dates civiles, centimes entiers avec validation des entités et références. Index unique `(account_id,external_id)` lorsque renseigné ; aucun dédoublonnage par simple libellé/montant.
- `AlfredData` et `validateAlfredData` constituent le contrat ; la mémoire et SQLite doivent conserver les mêmes invariants. `loadAll()` réunit en un snapshot ; `toForecastInput()` exclut l'historique-only des calculs pertinents.
- `LiveRepository.deleteAccountCascade` exige le mot SUPPRIMER, effectue la cascade atomique **locale**, conserve la contrepartie des virements des autres comptes en opération manuelle, nettoie les préférences associées. Aucune suppression dans la banque ; réactivation explicite nécessaire pour un compte importé supprimé.
- `importStatement`, `importHistorical`, `refreshCalendar`, `confirmSalaryPeriod`, `saveEnvelope` sont des écritures structurées ; éviter SQL ad hoc côté composant. Ne pas calculer le solde d'hier à partir d'un instantané actuel.


### Instantané en attente (0.11.0)
`mb_pending_snapshot` est une table additive par compte avec cascade locale. Les lignes PDNG et leur dernier état de lecture sont enregistrés atomiquement avec le relevé via `persistPending`; `AlfredData.bankPending` ne devient jamais une écriture BOOK durable. Depuis 0.13.15/16, les lignes vérifiées sont projetées en mémoire dans les calculs, classements et rapprochements ; la confirmation de paie reste BOOK seulement. Un échec de lecture PDNG marque l'ancien instantané comme non vérifié, sans supprimer de données comptables. Une lecture historique personnalisée ne le remplace pas. Les suppressions de compte retirent aussi cet instantané.

## Reprise SQLite

L’exception Android `NativeDatabase.execAsync / java.lang.NullPointerException` signalée à l’ouverture correspond au défaut de handle JNI partagé documenté dans [Expo #48999](https://github.com/expo/expo/issues/48999), notamment les SDK 53–57. La source installée Expo SQLite 16.0.10 confirme que le constructeur peut retourner une connexion mise en cache et que la libération d’un objet partagé libère le binding natif ; c’est une cause probable, pas une preuve sur le téléphone. La concurrence des statements est aussi documentée dans [Expo #48995](https://github.com/expo/expo/issues/48995). Alfred ouvrait sans `useNewConnection`, proposait un Retry non sérialisé et lisait 11 tables en parallèle.

La correction conserve exactement le fichier `alfred-jalon1.db` et les migrations v1–v13. Une seule ouverture/migration en cours et référence forte au dépôt par runtime ; nouvelle connexion native au même fichier (pas de nouvelle base), lecture du schéma et des données avant installation, requêtes SQLite séquentielles, une file locale commune si l’écran est recréé. En cas de handle natif invalidé, une seule nouvelle tentative à l’ouverture ; ne pas rappeler/fermer un JNI empoisonné. Si l’échec persiste, Retry explicite recommence avec une connexion neuve. Pas de réinitialisation, pas d’effacement ni d’import forcé. Une erreur de migration non transitoire arrête le parcours ; aucun rejeu automatique d’une modification ou lecture bancaire. Un handle valide ayant échoué est fermé seulement après la fin des appels et de la transaction. Un schéma plus récent inconnu est refusé.

Le panneau d’erreur affiche une explication française et un vrai bouton Réessayer. Les diagnostics locaux ne contiennent que phase/code/numéro de tentative, ni message natif brut, ni SQL, ni identifiant bancaire ni donnée financière. Les tests injectent le rejet natif exact, simultanéité/retry et migration SQLite réelle v11→v12 interrompue puis reprise, avec préservation des comptes et opérations. Le correctif n’affirme pas que le téléphone de Manu a été reproduit ; validation physique nécessaire.

## Tests utiles
[repositories.test.ts](../mobile/tests/repositories.test.ts), [live-bank.test.mjs](../mobile/tests/live-bank.test.mjs), [review-090.test.mjs](../mobile/tests/review-090.test.mjs), [calendar.test.mjs](../mobile/tests/calendar.test.mjs), [test-copies.test.mjs](../mobile/tests/test-copies.test.mjs). Vérifier sur téléphone migration depuis la version signée précédente sans désinstaller ni effacer. Un test sur repository mémoire ne prouve pas une migration SQLite réelle. [Tests de reprise de SQLite](../mobile/tests/sqlite-boot.test.mjs). Voir [état actuel](etat-actuel.md) pour la recette native exécutée.

### 0.12.3 : classements locaux sans migration destructive
Les règles `operationMatchers`, les identifiants en revue `matchingReviewIds` et les catégories réutilisables `operationCategories` sont des extensions validées du JSON app_preferences. La catégorie de l'opération utilise la colonne locale existante `category_id`. La classification auto d'une nouvelle écriture BOOK est enregistrée dans la transaction SQLite du relevé : aucun montant, date, identité, solde ni état ignoré modifié. Les règles sont bornées par compte et retirées lors de la suppression du compte. Les anciennes pochettes ponctuelles conservent leurs données/fréquence ; l'option disparaît du nouveau formulaire.

### 0.12.4 : préférences d’affichage
`budgetRhythm` et `mainAccountId` sont validés dans app_preferences existant, sans nouveau schéma ni migration destructive. Le compte principal supprimé est retiré du JSON ; toutes les allocations, journaux de paie et transactions des comptes conservés restent inchangés. Retrait de Tâches : aucun effacement des anciennes données.


### Préférences d’interface séparées
`uiProfile` est une clé JSON versionnée dans les préférences locales ; les paramètres actuels validés par [uiProfile.ts](../mobile/src/design/uiProfile.ts) et [dailyBudget.ts](../mobile/src/data/dailyBudget.ts) préservent les anciennes clés mais ne restaurent pas le profil riche supprimé. La présentation ne modifie ni modèle métier, ni tables de données.
`saveEnvelope` (mémoire et SQLite) accepte un JSON de préférences préparé via `pocketRulePreferences` uniquement lorsque la règle choisie à la création/édition change. En SQLite l’enregistrement pochette/objectif, allocation/provision existantes et règle est transactionnel. Le test de rollback simule une écriture de préférence refusée ; aucun schéma modifié.

### 0.13.1
Migration additive v11 : `recurring_forecasts.budget_rule` nullable ; anciens éléments inchangés. Snapshots de paie historiques documentaires en JSON, distincts des provisions ; les comptes et les transactions sont conservés.

### 0.13.15 — Projection réversible des PDNG
Aucune migration destructrice. `mb_pending_snapshot` conserve le JSON par compte, classification, décision et éventuellement lien de prévision/choix de borne de cycle. Les transactions BOOK persistées restent séparées : le calcul commun crée des lignes projetées exclusivement en mémoire, pour l'implication financière et non pour les mutations de registre. Les choix expirent comme avant et ne se transmettent que par référence bancaire fiable sous les contraintes de conservation. Aucune avance irréversible de paie ou de provision basée sur la projection. [bankPending.ts](../mobile/src/data/bankPending.ts), [liveBank.ts](../mobile/src/data/liveBank.ts).
