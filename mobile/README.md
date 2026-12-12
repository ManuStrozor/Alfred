# Alfred Mobile — jalon 2

Application Android + iOS d'Alfred, **dans le même dépôt** que l'Apps Script
mais **strictement séparée** : rien ici n'importe `gas/`, et `gas/` n'est pas
touché. On transpose l'apparence et les idées, pas les fichiers.

Statut au 2026-12-12 : **jalon 2**. Expo SDK 54 est installé, le typecheck
complet (écrans + composants + domaine) passe, le bundle Android s'exporte
(`npx expo export --platform android`, 1 107 modules) et `expo-doctor`
passe 18/18. La couche données est branchée : repositories SQLite
(expo-sqlite, schéma v1) + adaptateur mémoire pour les tests, seed de
démonstration fictif appliqué une fois si la base est vide, écrans
Budget/Estimer/Prévisionnel alimentés par la base (plus aucune donnée en
dur dans les écrans), et CRUD minimal via le menu ☰ → Gérer (transaction,
compte depuis un modèle, pochette). Le rendu sur téléphone réel reste à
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
    repositories.test.ts     4 tests couche données (adaptateur mémoire)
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

## Tests

```bash
cd mobile
npm install
npm test            # 19 tests domaine + repositories (node:test)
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
git checkout feat/mobile-foundation   # ou main après fusion de la PR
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
2. CRUD complet : édition/suppression (swipe), charges récurrentes,
   transferts, allocations de pochettes, menu/modales empilées.
3. Suppression du seed démo + onboarding premier compte réel.
4. Migration depuis Sheets avec rapport d'anomalies, fonctionnement en
   parallèle 1 à 2 périodes.
5. Phase 2 : mini-backend + connexion bancaire multi-banques.

## Questions ouvertes pour Manu (non bloquantes)

1. **Période budgétaire** : mois calendaire, ou calée sur la paie ? Et le
   rituel « Passer en paie » doit-il survivre comme écran bilan, ou disparaître ?
2. **Pochettes** : les 4 anciennes règles (Besoins/Envies/Épargne/Dette)
   comme pochettes par défaut te conviennent-elles, et les pockets Revolut
   doivent-ils être remplacés par les pochettes internes ou suivis côté banque ?
