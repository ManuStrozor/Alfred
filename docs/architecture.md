# Architecture — exécution et limites

> Alfred Android est autonome ; ses deux services Cloudflare sont Alfred Bank et Alfred MCP. Le second intègre le stockage chiffré et conserve une passerelle Sites privée pour l’intégration ChatGPT. Voir [contrat](chatgpt.md).

La carte des pages et la bibliothèque commune sont dans [l'architecture de présentation](composants.md).

**Secteur :** composition du projet. Pour la logique métier voir [Budget](budget.md) ; pour les connexions [Banques](banques.md).

## Architecture effective Android
Expo SDK 54 / React Native 0.81 / React 19 / TypeScript 5.9. Le point d'entrée de l'APK est le champ `main` de [mobile/package.json](../mobile/package.json) : [jalon2.js](../mobile/jalon2.js) appelle `registerRootComponent` avec [JalonDeux.tsx](../mobile/JalonDeux.tsx). Ce dernier est **l'écran racine effectif** (composition, navigation, chargement, sauvegarde, données et actions). Les sources actives appartiennent à cette application ; les fixtures de tests sont isolées.

```text
UI JalonDeux ──→ calculs métier purs (src/data et src/domain)
      ├───────→ LiveRepository ──→ SqliteAlfredRepository ──→ SQLite local
      ├───────→ LiveBankPanel ──→ privateBank.rpc HTTPS
      │                            └─ Alfred Bank ──→ Durable Object BankOwner
      │                                          └─ Enable Banking (AIS)
      └───────→ ChatGptConnector ──→ Alfred MCP (Durable Object chiffré)
                     ↑                       └─ passerelle privée → ChatGPT
              proposition typée, validation propriétaire puis services locaux
```

- [mobile/src/domain/types.ts](../mobile/src/domain/types.ts) définit les entités ; [money.ts](../mobile/src/domain/money.ts) et [dates.ts](../mobile/src/domain/dates.ts) les primitives. Montants en centimes signés sûrs, dates civiles ISO, règles calendaires sans flottants monétaires.
- [repositories.ts](../mobile/src/data/repositories.ts) définit le contrat `AlfredRepository`, la forme `AlfredData` et `MemoryAlfredRepository` ; [sqliteRepository.ts](../mobile/src/data/sqliteRepository.ts) est l'adaptateur natif. [liveBank.ts](../mobile/src/data/liveBank.ts) étend SQLite pour la banque. L'interface exploite des snapshots locaux recalculés plutôt que le serveur comme base de données.
- [LiveBankPanel.tsx](../mobile/LiveBankPanel.tsx) reste monté même lorsqu'il est masqué, pour le retour navigateur et le rafraîchissement partagé. [privateBank.ts](../mobile/src/data/privateBank.ts) est la frontière RPC et SecureStore. [worker.mjs](../bank-worker/worker.mjs) est le service privé, non un serveur central de budget.
- Les contrats chiffrés et l’autorisation du [MCP](../chatgpt-mcp/) partagent le même Worker ; le stockage des instantanés est son Durable Object, défini dans le module `chatgpt-mcp/relay/`. La couche d’autorisation dispose de stockages D1/KV distincts. La passerelle privée ne stocke pas d’instantané. Android reste maître de la base réelle.
- Les fixtures fictives et les adaptateurs simulés sont hors graphe de l’APK, dans les tests des composants. Le vrai parcours part de `openLiveRepository` ; aucun accès distant réel n’est requis pour tester.

## Historique
L’ancienne application Google Apps Script et les prototypes Android ne sont plus présents sur `main` ; leurs sources et recettes restent accessibles dans [Git](historique.md). Ni Sheets, ni Apps Script, ni Google Tasks ne participent au moteur Android.

## Avant toute modification transversale
Identifier le chemin exécuté via `main`, garder les calculs purs et les écritures atomiques, préserver l'identité APK et la base, tester les couches réellement touchées . Voir [livraison](livraison.md).
