# Alfred Mobile — refonte UI fidèle (v0.2.0)

Application Android + iOS d'Alfred, **dans le même dépôt** que l'Apps Script
mais **strictement séparée** : rien ici n'importe `gas/`, et `gas/` n'est pas
touché. On transpose l'apparence et les idées, pas les fichiers.

Statut au 2026-12-12 : jalons 1 à 4 fusionnés dans `main`
(PR #3 à #6), puis **refonte UI fidèle** sur branche dédiée après le
retour de Manu sur le premier APK (thème respecté, mais écrans/cartes/
menu trop éloignés de l'Apps Script). Expo SDK 54, repositories SQLite
(expo-sqlite, schéma v3 : préférences UI persistées) + adaptateur
mémoire pour les tests, seed de démonstration fictif.
Nouveautés du jalon 4, sur décisions de Manu : **pochettes-sous-comptes
façon pockets Revolut, tenues par Alfred pour n'importe quelle banque**
(alimentation automatique à la paie, prélèvements rattachés par
organisme, reste à vivre = libre sur le compte principal) et **paie
sans jour par défaut** : déclarée par l'utilisateur ou détectée sur le
compte puis confirmée, bascule discrète sans écran bilan, annulation
possible. La refonte restaure la structure d'origine : nav basse en
pilule avec icônes SVG, hub Menu pleine page (Tâches, Outils, Comptes,
Paramètres et sous-menus), carte héros épurée, transactions récentes
avec date/sous-ligne/swipe/« Tout afficher », donut avec légende
grille 2 colonnes sélectionnable et centre « Reste », modales Charges
et Transactions, Tâches, Comptes, Paramètres (Profil/Mammouth,
Confidentialité, Apparence/Interface, Système), splash A.L.F.R.E.D,
masquage des montants, thème clair, toasts, pull-to-refresh. L'écran
inventé « Gérer » a disparu : ses formulaires vivent dans les
écrans/modales d'origine. Le rendu sur téléphone réel reste à
valider par Manu via l'APK de test (voir « Lancer »).

## Décisions

### Stack : Expo / React Native / TypeScript, local-first

- Manu vient de JavaScript/Apps Script : TypeScript est la marche la plus
  courte, et les types corrigent exactement ce qui manquait (montants,
  comptes, règles).
- UI 100 % sur mesure des deux côtés (cartes glass, donut SVG, nav
  flottante) avec les design tokens extraits de `gas/styles/Styles.html` :
  Android et iOS se ressembleront, et ressembleront à l'actuel.
- EAS Build/Submit permet de compiler et soumettre iOS sans Mac.
- SQLite sur l'appareil = source de vérité, hors ligne d'abord. Aucune
  donnée financière ne part sur un serveur au MVP.
- Rust écarté comme fondation mobile (outillage jeune, frontière FFI
  coûteuse pour un moteur qui tient en TypeScript pur et testé) ;
  Flutter reste le plan B crédible si l'identité pixel-parfaite prime.

### Fondamentaux revus (le « challenge » demandé)

| Avant (Apps Script) | Maintenant |
|---|---|
| LEP/Livret A/CSL codés en dur, taux unique rétroactif | Comptes **dynamiques** ; LEP/Livret A/LDDS/CSL = modèles pré-remplis, taux **datés** et historisés |
| Versement d'épargne saisi en négatif, signe implicite | **Transfert typé**, montant toujours positif, source → destination |
| « Budget disponible » non cumulatif, sens ambigu | Trois grandeurs définies : solde prévisionnel (stock cumulatif), reste à vivre (flux), marge journalière |
| Intérêts approximés au mois, capitalisés en janvier | Intérêts **par quinzaine**, capitalisation au 31/12, jamais négatifs |
| Plafond : alerte partielle | Versement plafonné, **débordement** redirigé et événement visible |
| Charge prévue + transaction réelle = double comptage | **Rapprochement** : une occurrence réalisée ne compte qu'une fois |
| Pockets Revolut via Google Tasks | **Pochettes-sous-comptes** tenues par Alfred pour toute banque, alimentées à la paie |
| Clôture destructive qui déplace les données | Transactions permanentes, période budgétaire = paramètre d'agrégation |
| Montants en flottants | **Centimes entiers** partout, formatage à l'affichage |
| Déduplication par date\|montant\|libellé | `external_id` bancaire d'abord, heuristique en secours |

### Connexion bancaire : porte ouverte, backend plus tard

Aucun secret dans l'appli, jamais. La connexion « toute banque » passera par
un **mini-backend** (phase 2) qui détiendra les clés de l'agrégateur PSD2
(Enable Banking ou autre), gérera le consentement et exposera une API
étroite : connexions, soldes, transactions depuis une date. L'appli ne
connaîtra que l'abstraction `bank_connections` / `bank_account_links`
(voir `src/data/schema.ts`) ; Revolut n'est plus un cas spécial.

## Structure

```
mobile/
  app/
    _layout.tsx              Coquille racine (thème, splash, toasts)
    (tabs)/
      _layout.tsx            Nav pilule Budget/Estimer/Prévisionnel + ☰ (badge tâches)
      index.tsx              Budget : héros épuré, comptes, transactions récentes, donut
      estimer.tsx            « Puis-je dépenser X ? » (Auj./Dem.)
      previsionnel.tsx       Soldes cumulatifs, colonnes dynamiques, séparateurs d'année
    menu.tsx                 Hub Menu : Tâches, Outils, Comptes, Paramètres
    taches.tsx               Tâches dérivées + pochettes (configurer, créer, allouer)
    meteo.tsx                Météo budgétaire (paliers, ratio, dépense max)
    transactions.tsx         Transactions du mois (filtre règle, swipe)
    transaction.tsx          Ajouter / modifier une transaction
    charges.tsx              Charges (filtres, résumé, swipe)
    charge.tsx               Ajouter / modifier une charge
    outils/                  Passer en paie (déclarer / confirmer / annuler)
    comptes/                 Connecter (phase 2), connexions affichées, transfert
    parametres/              Profil, confidentialité, apparence, interface, système
  src/
    domain/                  Moteur financier PUR, zéro dépendance UI/DB
      money.ts  dates.ts  types.ts  templates.ts
      interest.ts            Quinzaine, plafonds, débordement
      forecast.ts            Occurrences, rapprochement, prévisionnel cumulatif
      budget.ts              Reste à vivre, marge, météo, estimer
      period.ts              Période paie-à-paie affichée au mois (jalon 3)
      pockets.ts             Pochettes-sous-comptes, alimentation à la paie, donut
    design/
      tokens.ts              Palette/rayons extraits de l'Apps Script (clair + sombre)
      components.tsx         GlassCard, HeroAmount, WeatherLine, Donut, FloatingNav, toasts, splash
      preferences.ts         Préférences UI (thème, masquage, nav, splash, objectif, Mammouth)
      screenHelpers.ts       Parse montants FR, exécution + toast
    data/
      schema.ts              DDL SQLite v1+v2+v3 (préférences, local-first)
      tasks.ts               Tâches dérivées (paie détectée, pochettes à configurer)
      repositories.ts        Abstraction + adaptateur mémoire (tests)
      sqliteRepository.ts    Adaptateur expo-sqlite (migrations, mapping)
      seed.ts                Seed FICTIF de démonstration, mois courant
      store.tsx              Contexte React : charge, écrit, recharge
  tests/
    domain.test.ts           15 tests métier (node:test)
    repositories.test.ts     tests couche données + CRUD (adaptateur mémoire)
    period.test.ts           tests période paie-à-paie (jalon 3)
    pockets-pay.test.ts      tests pochettes + détection de paie (jalon 4)
    ui.test.ts               préférences, updateAccount, tâches dérivées (refonte UI)
```

## Définitions financières (à valider)

- **Solde prévisionnel** : stock cumulatif du compte en fin de période si
  tout se passe comme prévu (faits + occurrences non réalisées).
- **Reste à vivre** : flux de la période — revenus réels et prévus, moins
  dépenses réelles, charges prévues restantes et épargne prévue. Indépendant
  du solde d'ouverture.
- **Marge journalière** : solde prévisionnel réparti sur les jours restants,
  charges datées restantes déjà réservées.
- **Météo** : ratio marge journalière / rythme initial de la période, seuils
  repris de l'Apps Script (Tempête < 0, Orage < 0,2, Pluie < 0,5,
  Éclaircie < 0,8, Soleil < 1,1, Grand soleil au-delà). Si le rythme initial
  est ≤ 0, aucun ratio n'est fabriqué : classement sur le signe de la marge.
- **Confirmé par Manu (2026-12-12)** : dans l'appli actuelle, le libellé est
  « budget prévisionnel » (pas « budget disponible ») et il correspond au
  **reste à vivre** du mois. Le héros de l'écran Budget garde donc ce
  libellé et cette grandeur, le solde prévisionnel en sous-ligne.

## Période budgétaire : paie à paie, affichée au mois (jalon 3)

Confirmé par Manu le 2026-12-12 : la paie tombe **entre le 25 et le
30**, à une date exacte inconnue à l'avance, et elle finance le budget
du **mois suivant**. La période réelle est donc de paie à paie, avec une
frontière floue entre la paie et le 1er du mois suivant — mais l'écran
reste simple : « Budget prévisionnel · janvier », aucun décalage de
dates à gérer. Modèle implémenté dans `src/domain/period.ts`, testé
dans `tests/period.test.ts` :

1. **Mois financé** : chaque paie finance un mois d'affichage. Paie du
   25 au 30 décembre → janvier. Paie en retard le 2 janvier → janvier.
   Paie en avance le 23 décembre rattachée à l'occurrence prévue de
   décembre → janvier (le rattachement prime sur la date).
2. **Partition sans double comptage** : la période du mois affiché
   commence le jour de la paie qui le finance et se termine la veille
   de la paie suivante. Chaque transaction et chaque charge prévue
   tombe dans exactement une période. Le salaire prévu est remplacé,
   jamais doublé, quand la paie réelle réalise l'occurrence.
3. **Bascule** : le héros passe au mois suivant le jour où la paie est
   reçue (enregistrée). Avant, il reste sur le mois courant et l'écran
   montre un aperçu du mois suivant (« Paie attendue entre le 25 et le
   30 · budget de janvier en préparation : … »). Si rien n'est
   enregistré au 1er, bascule quand même avec le salaire prévu compté
   une fois (statut « supposée », signalé à l'écran) ; la paie réelle
   arrivée ensuite ancre la période à sa vraie date et les dépenses
   de la fenêtre floue sont réassignées par recalcul, sans déplacer
   aucune donnée.
4. **Paie en retard** : avant le 1er, la période courante s'étend jour
   après jour jusqu'à l'arrivée de la paie ; la marge journalière se
   recalcule sur les jours restants (jamais de division par zéro).
5. **Février** : fenêtre 25–30 bornée au dernier jour du mois
   (jusqu'au 29 les années bissextiles).
6. **Aucun jour de paie par défaut** (décision Manu, jalon 4) : pas de
   « 28 » inventé. Bascule quand l'utilisateur déclare sa paie reçue
   (☰ → Outils → Passer en paie), ou quand Alfred détecte le salaire dans les
   transactions du compte connecté (libellé, émetteur récurrent,
   montant proche, fenêtre habituelle) et que l'utilisateur confirme —
   bascule discrète, pas d'écran bilan « Passer en paie », annulation
   possible. Une date attendue n'existe que si une prévision salaire
   datée ou un jour attendu explicite est configuré.
6. **Marge journalière** : reste à vivre ÷ jours restants. Le reste à
   vivre a déjà réservé les charges prévues restantes, on ne les
   soustrait pas deux fois ; le matelas du compte ne gonfle pas la
   marge. Le rythme initial inclut la paie déjà reçue, sinon la météo
   s'effondrerait le jour de la paie.

Exemples datés (salaire fictif 2 000 €, loyer 800 € le 5, épargne
200 € le 6) :

| Situation | Affichage | Période coulisses | Reste à vivre |
|---|---|---|---|
| 20/12, paie de décembre reçue le 28/11 | décembre | 28/11 → 27/12 | 1 000 € − dépenses |
| 27/12, paie attendue | décembre + aperçu janvier | aperçu 28/12 → 27/01 | aperçu 1 000 € |
| 28/12, paie reçue | **janvier** | 28/12 → 27/01 | 1 000 € − dépenses depuis le 28 |
| 23/12, paie en avance | **janvier** | 23/12 → 27/01 | 1 000 € |
| 31/12, paie non reçue | décembre (retard) | 28/11 → 31/12 étendue | recalculé, marge sur 1 jour |
| 01/01, toujours rien | **janvier** (supposée) | 28/12 → 27/01 | salaire prévu compté une fois |
| 02/01, paie reçue en retard | janvier | 02/01 → 27/01 | salaire réel, pas de double |

Hypothèses restantes : une seule paie principale par mois financé ;
la détection bancaire complète attendra la connexion multi-banques
(phase 2), la logique de détection/confirmation est déjà testée sur
transactions importées.

## Pochettes-sous-comptes (jalon 4)

Modèle confirmé par Manu, généralisé des pockets Revolut à **toute
banque**, y compris un compte lambda sans pockets : c'est Alfred qui
tient les pochettes, Revolut n'est plus un cas spécial et il n'y a pas
de double suivi.

- Autant de pochettes que voulu, chacune rattachée à un compte
  principal (ou globale), créées/configurées dans ☰ → Tâches.
- **À la paie**, chaque pochette est alimentée automatiquement du
  montant configuré (« dès que la paie arrive, mettre X € ici ») ; sans
  montant fixe, Alfred réserve la somme des prélèvements récurrents
  rattachés connus pour la période. Si les débits connus dépassent le
  montant configuré, ce sont eux qui sont réservés : pas de découvert
  surprise. Alimentation idempotente par mois financé.
- **Prélèvements rattachés** : abonnements et organismes (motifs
  marchands, ex. EDF, Netflix) puident dans leur pochette ; un débit
  qui matche est affecté automatiquement.
- **Reste à vivre** : une fois tout alloué à la paie, ce qui reste
  libre sur le compte principal (solde − réservé en pochettes,
  affiché sur l'écran Budget). Il diminue au fil des dépenses libres
  vers zéro ; les débits réservés diminuent compte et pochette
  ensemble et ne le touchent pas.


## Tests

```bash
cd mobile
npm install
npm test            # tests domaine + repositories + période (node:test)
npm run typecheck   # tsc strict, écrans + composants + domaine
npx expo-doctor     # 18/18 au jalon 2
npx expo export --platform android   # vérifie le bundle Metro
```

Le domaine est du TypeScript « effaçable » (aucun enum/namespace) : Node le
lit nativement, et Metro le compile tel quel.

## Lancer l'appli sur ton téléphone (Expo Go)

Prérequis : Node ≥ 22.6 sur l'ordinateur, téléphone et ordinateur sur le
même réseau Wi-Fi, application **Expo Go** installée sur le téléphone
(Play Store / App Store).

```bash
git checkout feat/mobile-jalon4   # ou main après fusion de la PR
cd mobile
npm install
npx expo start
```

Puis scanner le QR code affiché dans le terminal avec Expo Go (Android)
ou l'appareil photo (iOS). Au premier lancement, la base SQLite locale est
créée et remplie avec le seed de démonstration fictif (comptes « (démo) »,
mois courant) ; les ajouts via les écrans du menu ☰ sont ensuite persistés sur
l'appareil. Pour repartir de zéro : désinstaller Expo Go ou effacer ses
données, la base repartira du seed.

Ce qui n'a **pas** encore été vérifié : le rendu et les gestes sur
téléphone réel (bundle Android et typecheck, eux, sont verts), et le SQL
sur appareil (la logique repositories est testée via l'adaptateur mémoire ;
l'adaptateur SQLite partage les mêmes validations).

## Tester sans Expo Go : APK de test via GitHub Actions

Décision Manu (2026-12-12) : pas d'Expo Go ni d'ordinateur allumé pour
tester. Le workflow `.github/workflows/mobile-apk.yml` compile un APK
Android sur GitHub Actions à chaque push touchant `mobile/**` (branche
`feat/mobile-apk`, puis `main` après fusion), ou manuellement via
`workflow_dispatch` :

1. tests du domaine + typecheck,
2. `expo prebuild --platform android` (le dossier `android/` généré
   n'est pas commité, il est dans `.gitignore`),
3. `./gradlew assembleRelease` en arm64-v8a,
4. APK renommé `Alfred-mobile-<version>-<run>.apk` avec son sha256,
   attaché en artifact du run **et** publié en pré-release GitHub
   `apk-<run_number>` téléchargeable directement sur le téléphone.

Pour tester : ouvrir la pré-release sur le téléphone, télécharger
l'APK, l'ouvrir et autoriser l'installation d'applications inconnues
si Android le demande. Au premier lancement, les comptes « démo »
fictifs sont créés ; les ajouts via les écrans du menu ☰ sont persistés dans la
base SQLite de l'appareil, à vérifier en fermant puis rouvrant l'appli.

Limites assumées : l'APK est signé avec la clé **debug** du template
Expo (installable en direct, mais pas un build Play Store), il ne
contient que l'architecture arm64-v8a (téléphones récents 64 bits), et
les pré-releases `apk-*` sont explicitement exclues du déploiement
Apps Script (`deploy.yml`).

## Prochaines étapes proposées

1. Valider sur téléphone (APK de test) la ressemblance visuelle avec
   l'Apps Script, ajuster les tokens, vérifier la persistance SQLite
   après fermeture/réouverture.
2. CRUD : swipe édition/suppression dans les listes, édition des
   charges/transferts, menu/modales empilées comme l'Apps Script.
3. Suppression du seed démo + onboarding premier compte réel.
4. Migration depuis Sheets avec rapport d'anomalies, fonctionnement en
   parallèle 1 à 2 périodes.
5. Phase 2 : mini-backend + connexion bancaire multi-banques.

## Décisions tranchées le 2026-12-12

1. **Pas d'écran bilan « Passer en paie »** : bascule discrète à la
   déclaration ou à la détection confirmée de la paie, annulation
   possible.
2. **Pochettes** : Alfred fournit la couche pockets pour toute banque
   (voir section jalon 4) ; les 4 règles Besoins/Envies/Épargne/Dette
   restent des modèles de départ renommables, pas une structure figée.
3. **Aucun jour de paie par défaut** : déclaration utilisateur ou
   détection automatique du salaire sur le compte connecté.
