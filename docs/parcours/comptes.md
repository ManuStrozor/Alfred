# Comptes, épargne réelle et écritures manuelles

> **Archive — pas la spécification actuelle.** Audit, propositions et deltas d’anciennes versions. Pour les contrats en vigueur, consulter [comptes](../comptes.md). Les idées et statuts anciens ci-dessous ne valent pas autorisation ni preuve de livraison.


> **Delta 0.13.7** — CPT-01/02 : seule la carte Mes comptes de Budget permet de consulter/modifier. Panneau inférieur avec nom, réglages et détail ; accès replié aux comptes masqués/doublons ; logos de marque Enable Banking. Création manuelle retirée, anciens comptes et actions préservés.
> **Delta 0.13.0** — CPT-01/02 : Comptes distingue principal de navigation, paie et inclusion ; détail restitue le compte d’origine et liens Pochettes/Opérations explicitement ciblés. Connexions bancaires ouvre une page séparée. Exclusions internes dans Règles et vérifications ; réglages/destruction locale et saisie restent inchangés.
> La description d’audit ci-dessous demeure un état de référence historique.

Références : [Comptes et épargne](../comptes.md), [Données](../donnees.md). UI [JalonDeux.tsx](../../mobile/JalonDeux.tsx) : Screen section accounts (880–903), AccountDisplay (755), Expense (218), ManualCredit/Edit (663), Transfers (606), SavingsBook (637). Moteur [reservation.ts](../../mobile/src/data/reservation.ts), [liveBank.ts](../../mobile/src/data/liveBank.ts), [bookedTransfers.ts](../../mobile/src/data/bookedTransfers.ts), [savingsBook.ts](../../mobile/src/data/savingsBook.ts).

## CPT-01 — créer et ouvrir un compte (S)
- Menu → Comptes → + (ou accès accueil) → formulaire inline : courant / livret manuel à quinzaine, nom, solde initial signé EUR (livret non négatif), taux annuel saisi si livret. Validation centimes exacts et date aujourd'hui. `createTestAccount` malgré son nom est la création du compte manuel **réel** dans la base active, pas copie de test ; `createBook` livret. L'écran ouvre le compte créé, aucune banque appelée.
- Si livret réel disponible via banque, préférer connecter ; pas de détection automatique du doublon avant création. Créer manuellement seulement si inaccessible. Fermer + / changer compte pour abandonner ; nom/solde saisis peuvent rester en état local jusqu'à succès.
- Compte synchronisé créé via BNQ-03/04, pas par ce formulaire. Toucher ligne ouvre/ferme détail. Pour courant : réel, réservé, disponible ; pour épargne : solde distinct ; pour OTHR : nature non précisée, dernier état et éventuel « hors budget ».
- T : [portfolio.test.mjs](../../mobile/tests/portfolio.test.mjs), [savings-book.test.mjs](../../mobile/tests/savings-book.test.mjs), [live-bank.test.mjs](../../mobile/tests/live-bank.test.mjs). V : vide → compte, navigation et erreurs de saisie.

## CPT-02 — réglages compte / indépendances (S)
- Comptes → ligne → icône réglages. Renommer (nom non vide <=130), choisir compte principal seulement courant (préférence d'ouverture des sélecteurs), changer visibilité sur Budget (n'affecte pas calcul) ou inclusion au budget (change reste/météo/donut, pas connexion ni historique). Un compte exclu reste consultable/synchronisé.
- Compte bancaire : type courant/épargne avec confirmation et impact expliqué. OTHR nécessite confirmation explicite de liquidités avant inclusion (ne jamais inclure valeur de titres). Épargne réelle automatiquement hors budget. Pour manuel ressemblant à livret synchronisé, option doublon exclu du total Épargne, réversible, sans effacer ni fusionner. Ce n'est pas un déplacement d'argent.
- Retour/cache d'affichage : nom, préférence et autocalcul local immédiats ; aucun réseau. Nom du compte local peut diverger du libellé fournisseur (liste Banques). Filtres bancaires accessibles ici (OPE-05).
- T : [review-090.test.mjs](../../mobile/tests/review-090.test.mjs), [savings-071.test.mjs](../../mobile/tests/savings-071.test.mjs), [interface-070.test.mjs](../../mobile/tests/interface-070.test.mjs). V : variations de type OTHR, visibilité/inclusion, principal différent de paie.

## CPT-03 — noter revenu/dépense réels sur compte manuel (S)
- Comptes → détail compte non synchronisé sans référence bancaire et non `eb:` → Saisie manuelle → Noter une dépense / un revenu. Pas de + dans Opérations. Dépense : modal à date du jour, libellé, montant positif, catégorie, sélection automatique par mots reconnus ou pochette explicite / hors pochettes ; ambiguïté bloque tant que non choisie ; dépassement autorisé et réduit disponible, objectif limité à ce qui est épargné. Revenu : modal date entre ouverture et aujourd'hui, libellé, montant positif. `recordMatched` / `recordManualCredit`, faits locaux seulement.
- Éditer une écriture via relevé (OPE-03), supprimer par action si non rapprochée/non paie confirmée, confirmation ; n'affecte jamais solde serveur. Comptes réellement synchronisés refusent saisie manuelle qui falsifierait le solde.
- T : [expense.test.mjs](../../mobile/tests/expense.test.mjs), [envelopes.test.mjs](../../mobile/tests/envelopes.test.mjs), [parity.test.mjs](../../mobile/tests/parity.test.mjs), [local-lifecycle.test.mjs](../../mobile/tests/local-lifecycle.test.mjs). V : clavier et saisie annulation, journal manuel vs banque.

## CPT-04 — noter ou retirer un virement manuel (S)
- Comptes → compte manuel → Saisie manuelle → Virements → Noter un virement depuis ce compte ; destinataire différent, manuel EUR sans référence banque, montant positif, libellé facultatif, date aujourd'hui. Aperçu des deux soldes/réserves, négatif admissible averti. Confirmer seulement si mouvement déjà réalisé et non inclus dans les soldes de départ. `bookTransfer` écrit un virement local unique ; aucun ordre bancaire. Annuler sans mutation.
- Historique depuis chaque compte (source/destination) ; effacer virement non rapproché → confirmation, écriture retirée des deux comptes, pas d'annulation bancaire. Pas de second compte : guide d'ajout.
- T : [booked-transfers.test.mjs](../../mobile/tests/booked-transfers.test.mjs), [domain.test.ts](../../mobile/tests/domain.test.ts), [savings-071.test.mjs](../../mobile/tests/savings-071.test.mjs). V : source/destinataire inversés, double tap et suppression.

## CPT-05 — livret manuel et simulation d'intérêts (S)
- Comptes → détail d'un livret réglementé manuel → Mon livret : taux en bps datés (1 ou 16, >= quinzaine d'ouverture ; 0–100%), ajouter/corriger une date, effacer avec confirmation. Recalcule l'estimation, pas de crédit réel.
- Montant versement mensuel simulé → intérêts au 31/12 de cette année et scénario suivant, hypothèses détaillées (taux local, pas de taux officiel actualisé, quinzaines non configurées =0, pas fiscalité/plafonds dans ce scénario). Pas de persistance du versement simulé. Livret bancaire ne montre pas ce simulateur de taux manuel.
- T : [savings-book.test.mjs](../../mobile/tests/savings-book.test.mjs), [domain.test.ts](../../mobile/tests/domain.test.ts). V : modification de taux et comparaison au relevé, données fictives.

## CPT-06 — supprimer localement / réactiver (S)
- Réglages compte → Supprimer → détails de cascade, saisir exactement SUPPRIMER (espaces extérieurs retirés) → confirmation. `deleteAccountCascade` transaction locale : opérations, pochettes, provisions, prévisions, règles/préférences, données de rapprochement, attente ; conserve contrepartie des autres comptes sous écriture manuelle lorsque nécessaire. Ne supprime pas banque/consentement ni argent. Pour compte bancaire, tombstone empêche reimport automatique. Annuler Ne pas supprimer avant validation ; pas d'undo annoncé.
- Réactiver : Banques connectées → institution → compte → Synchroniser ce compte → confirmation Réactiver ; enlève tombstone, nouvelle lecture selon délai, jamais restauration d'anciennes pochettes. Déconnecter institution, oublier appairage et supprimer données locales sont trois choix distincts (BNQ-06).
- T : [review-090.test.mjs](../../mobile/tests/review-090.test.mjs), [live-bank.test.mjs](../../mobile/tests/live-bank.test.mjs). V : suppression fictive isolée, compte et paie principale retombent sur valide ; refus sans mot ; réactivation explicite uniquement.
