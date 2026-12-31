# Architecture — exécution et limites

> Le connecteur ChatGPT a son propre relais et un Site privé : publication d'instantanés et demandes locales approuvées, indépendants du Worker bancaire. Voir [contrat](chatgpt.md).

La carte des pages et la bibliothèque commune sont dans [l'architecture de présentation](composants.md).

> **0.13.16** : [assainissement et inventaire historique](audit-01316.md). Les écrans prototypes sont retirés de la branche courante ; les fixtures fictives strictement nécessaires aux tests sont isolées dans `mobile/tests/fixtures/`. Le point d'entrée actif et GAS restent distincts.


**Secteur :** composition du projet. Pour la logique métier voir [Budget](budget.md) ; pour les connexions [Banques](banques.md).

## Architecture effective Android
Expo SDK 54 / React Native 0.81 / React 19 / TypeScript 5.9. Le point d'entrée de l'APK est le champ `main` de [mobile/package.json](../mobile/package.json) : [jalon2.js](../mobile/jalon2.js) appelle `registerRootComponent` avec [JalonDeux.tsx](../mobile/JalonDeux.tsx). Ce dernier est **l'écran racine effectif** (composition, navigation, chargement, sauvegarde, données et actions). Ne pas modifier par défaut les anciens écrans dans `mobile/app/`, `JalonUn.tsx` ou l'ancien `store.tsx` en pensant modifier la version livrée.

```text
UI JalonDeux ──→ calculs métier purs (src/data et src/domain)
      ├───────→ LiveRepository ──→ SqliteAlfredRepository ──→ SQLite local
      ├───────→ LiveBankPanel ──→ privateBank.rpc HTTPS
                                   └─ Worker ──→ Durable Object BankOwner
                                                   └─ Enable Banking (AIS)
      └───────→ ChatGptConnector ──→ relais dédié (chiffré) ──→ Site privé / MCP
                     ↑ demande typée, validation propriétaire puis services locaux
```

- [mobile/src/domain/types.ts](../mobile/src/domain/types.ts) définit les entités ; [money.ts](../mobile/src/domain/money.ts) et [dates.ts](../mobile/src/domain/dates.ts) les primitives. Montants en centimes signés sûrs, dates civiles ISO, règles calendaires sans flottants monétaires.
- [repositories.ts](../mobile/src/data/repositories.ts) définit le contrat `AlfredRepository`, la forme `AlfredData` et `MemoryAlfredRepository` ; [sqliteRepository.ts](../mobile/src/data/sqliteRepository.ts) est l'adaptateur natif. [liveBank.ts](../mobile/src/data/liveBank.ts) étend SQLite pour la banque. L'interface exploite des snapshots locaux recalculés plutôt que le serveur comme base de données.
- [LiveBankPanel.tsx](../mobile/LiveBankPanel.tsx) reste monté même lorsqu'il est masqué, pour le retour navigateur et le rafraîchissement partagé. [privateBank.ts](../mobile/src/data/privateBank.ts) est la frontière RPC et SecureStore. [worker.mjs](../bank-worker/worker.mjs) est le service privé, non un serveur central de budget.
- Les modules de prototype sont conservés dans le [commit historique et inventaire de l’audit](audit-01316.md) ; les fixtures fictives utiles aux tests sont hors graphe de l’APK. Le vrai parcours part de `openLiveRepository`, pas d’une démo.
- `sandbox/enable-banking/` contient adaptateur et essais de contrat historiques. Aucun besoin de sandbox externe ni d'autorisation réelle pour tester.

## Génération GAS historique
Le [README](../README.md) et [CLAUDE.md](../CLAUDE.md) décrivent surtout le modèle historique : [Alfred.js](../gas/Alfred.js), [App.html](../gas/App.html), [Script.html](../gas/scripts/Script.html), [Styles.html](../gas/styles/Styles.html), classeur Google Sheet. GAS reste source de référence visuelle/ergonomique, éventuellement de migration privée ponctuelle. Il ne faut pas réintroduire Sheets, Apps Script, Google Tasks ou Gemini dans l'exécution Android. Les anciens jalons et audits (p. ex. [PARITE-0.6.0](../mobile/PARITE-0.6.0.md)) apportent du contexte, mais ne définissent pas l'état courant.

## Avant toute modification transversale
Identifier le chemin exécuté via `main`, garder les calculs purs et les écritures atomiques, préserver l'identité APK et la base, tester les couches réellement touchées ; ne pas modifier GAS pour corriger Android. Voir [livraison](livraison.md).
