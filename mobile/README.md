# Alfred Mobile — jalon 3

Application Android + iOS d'Alfred, **dans le même dépôt** que l'Apps Script
mais **strictement séparée** : rien ici n'importe `gas/`, et `gas/` n'est pas
touché. On transpose l'apparence et les idées, pas les fichiers.

Statut au 2026-12-12 : **jalon 3** (jalons 1 et 2 fusionnés dans `main`,
PR #3 et #4). Expo SDK 54 installé, typecheck complet vert, bundle
Android exporté, repositories SQLite (expo-sqlite, schéma v1) +
adaptateur mémoire pour les tests, seed de démonstration fictif.
Nouveautés du jalon 3 : **période budgétaire paie-à-paie affichée au
mois** (voir section dédiée) et **CRUD complet raisonnable** via le
menu ☰ → Gérer : transaction (ajout/édition/suppression), charges
récurrentes (créer, lister avec prochaine occurrence, supprimer),
transferts typés entre comptes, allocations de pochettes, compte
depuis un modèle, pochette. Le rendu sur téléphone réel reste à
valider par Manu via Expo Go (voir « Lancer »).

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
| Pockets Revolut via Google Tasks | **Pochettes** internes, distinctes des comptes |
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
    _layout.tsx              Coquille racine (sombre par défaut)
    (tabs)/
      _layout.tsx            Nav basse flottante Budget/Estimer/Prévisionnel + menu
      index.tsx              Budget : héros, météo, comptes épinglés, donut
      estimer.tsx            « Puis-je dépenser X ? »
      previsionnel.tsx       Soldes cumulatifs, colonnes dynamiques, événements
    gerer.tsx                Menu ☰ : ajouter transaction / compte / pochette
  src/
    domain/                  Moteur financier PUR, zéro dépendance UI/DB
      money.ts  dates.ts  types.ts  templates.ts
      interest.ts            Quinzaine, plafonds, débordement
      forecast.ts            Occurrences, rapprochement, prévisionnel cumulatif
      budget.ts              Reste à vivre, marge, météo, estimer
      period.ts              Période paie-à-paie affichée au mois (jalon 3)
      pockets.ts             Soldes de pochettes, donut
    design/
      tokens.ts              Palette/rayons extraits de l'Apps Script
      components.tsx         GlassCard, HeroAmount, WeatherBadge, Donut, FloatingNav
    data/
      schema.ts              DDL SQLite v1 (local-first)
      repositories.ts        Abstraction + adaptateur mémoire (tests)
      sqliteRepository.ts    Adaptateur expo-sqlite (migrations, mapping)
      seed.ts                Seed FICTIF de démonstration, mois courant
      store.tsx              Contexte React : charge, écrit, recharge
  tests/
    domain.test.ts           15 tests métier (node:test)
    repositories.test.ts     tests couche données + CRUD (adaptateur mémoire)
    period.test.ts           tests période paie-à-paie (jalon 3)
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
5. **Février** : fenêtre 25–30 et jour attendu (28 par défaut) bornés
   au dernier jour du mois — paie attendue le 28 février pour le budget
   de mars, fenêtre jusqu'au 29 les années bissextiles.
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

Hypothèses restantes : jour attendu par défaut le 28 (configurable
dans `PayConfig`), une seule paie principale par mois financé, et la
paie est repérée par rattachement à la prévision « Salaire » ou au
libellé salaire/paie sur le compte principal.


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
git checkout feat/mobile-jalon3   # ou main après fusion de la PR
cd mobile
npm install
npx expo start
```

Puis scanner le QR code affiché dans le terminal avec Expo Go (Android)
ou l'appareil photo (iOS). Au premier lancement, la base SQLite locale est
créée et remplie avec le seed de démonstration fictif (comptes « (démo) »,
mois courant) ; les ajouts via ☰ → Gérer sont ensuite persistés sur
l'appareil. Pour repartir de zéro : désinstaller Expo Go ou effacer ses
données, la base repartira du seed.

Ce qui n'a **pas** encore été vérifié : le rendu et les gestes sur
téléphone réel (bundle Android et typecheck, eux, sont verts), et le SQL
sur appareil (la logique repositories est testée via l'adaptateur mémoire ;
l'adaptateur SQLite partage les mêmes validations).

## Prochaines étapes proposées

1. Valider sur téléphone (Expo Go) la ressemblance visuelle avec
   l'Apps Script, ajuster les tokens, vérifier la persistance SQLite
   après fermeture/réouverture.
2. CRUD : swipe édition/suppression dans les listes, édition des
   charges/transferts, menu/modales empilées comme l'Apps Script.
3. Suppression du seed démo + onboarding premier compte réel.
4. Migration depuis Sheets avec rapport d'anomalies, fonctionnement en
   parallèle 1 à 2 périodes.
5. Phase 2 : mini-backend + connexion bancaire multi-banques.

## Questions ouvertes pour Manu (non bloquantes)

1. **Rituel « Passer en paie »** : la période paie-à-paie est implémentée
   (jalon 3) sans clôture destructive ; un écran bilan de période à la
   réception de la paie te serait-il utile, ou la bascule silencieuse suffit ?
2. **Pochettes** : les 4 anciennes règles (Besoins/Envies/Épargne/Dette)
   sont les pochettes par défaut (modèles renommables, hypothèse jalon 3) ;
   les pockets Revolut doivent-ils être remplacés par les pochettes
   internes ou suivis côté banque ? Non tranché, non bloquant.
