# Comptes, épargne et virements

**Sources :** [reservation.ts](../mobile/src/data/reservation.ts), [liveBank.ts](../mobile/src/data/liveBank.ts), [savingsBook.ts](../mobile/src/data/savingsBook.ts), [bookedTransfers.ts](../mobile/src/data/bookedTransfers.ts), [domain/interest.ts](../mobile/src/domain/interest.ts), [worker.mjs](../bank-worker/worker.mjs).

## Comptes
- Compte local EUR manuel ou bancaire importé (`eb:` + clé stable). `bankAccountKind` interprète SVGS → épargne, CACC → courant, inconnu → unknown ; ne pas supposer que le type de solde détermine le type du compte.
- `euroPortfolio` expose tous comptes actifs EUR ; `monthlyBudgetPortfolio` uniquement ceux éligibles au mois ; `isSavingsAccount` distingue épargne réelle. La préférence de visibilité accueil est indépendante de `excludedFromBudget`. Une banque exclue peut rester connectée et ses opérations consultables. Épargne virtuelle dans pochettes reste une catégorie budgétaire, pas un deuxième patrimoine.
- Livret réel connecté si exposé par fournisseur ; sinon livret local explicite. Ne pas dupliquer le même compte ; préserver les réglages de classement. Supprimer un compte exige confirmation et cascade locale ; déconnecter est une autre action, distincte du retrait local (voir [données](donnees.md)).
- `selectBankBalance` choisit EUR et types compatibles : disponible ITAV/CLAV prioritaire quand demandé, sinon comptabilisé ITBD/CLBD ; XPCD instantané et OTHR seulement opt-in si pas de meilleur candidat. Choix par dates/horodatage concordant, jamais par premier élément. OTHR accepte seulement date du jour ou absente et montant unique ; affichage « Solde bancaire », nature non garantie ; exclu par défaut tant que liquidité non confirmée.
- `BankBalanceReference` stocke asOf/observedAt/type/known ; indépendant du solde comptabilisé reconstitué. Si nature de solde change (OTHR / non-OTHR ou XPCD / autre), si instantané contredit l'ancien, ou si des écritures manuelles existent sur compte synchronisé, `importStatement` refuse la modification implicite. Ne jamais substituer zéro à un solde indisponible : conserver dernier état ou afficher l'erreur. Ne pas inventer le solde réel d'après des opérations manquantes.

## Livrets et transferts
`createBook`, `saveBookRate`, `bookOutlook` : livret réglementé, taux bps datés au 1er ou 16, intérêts quinzaine et capitalisation fin décembre (calcul [interest.ts](../mobile/src/domain/interest.ts)). Le taux saisi est local ; aucun taux réglementaire dynamique garanti.
`previewTransfer`/ `bookTransfer` : noter un **virement déjà effectué aujourd'hui** entre comptes manuels, cohérence des deux soldes, idempotence ; restriction pour comptes synchronisés. Aucun ordre bancaire, ne pas compter virement comme revenu/dépense externe.

## Tests
[balance-selection.test.mjs](../bank-worker/tests/balance-selection.test.mjs), [portfolio.test.mjs](../mobile/tests/portfolio.test.mjs), [savings-071.test.mjs](../mobile/tests/savings-071.test.mjs), [savings-book.test.mjs](../mobile/tests/savings-book.test.mjs), [booked-transfers.test.mjs](../mobile/tests/booked-transfers.test.mjs), [review-090.test.mjs](../mobile/tests/review-090.test.mjs). À valider sur téléphone : affichage solde exact fourni par banque, inclusion volontaire, cohérence après réimport, comptes externes sans double comptage. Le réel affiché reste celui que le fournisseur retourne.
