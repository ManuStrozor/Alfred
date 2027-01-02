# Stockage chiffré interne d’Alfred MCP

Ce module fournit le Durable Object `EncryptedRelay` et les primitives du protocole de publication et de proposition. Il est importé par le [Worker MCP](../README.md) et n'est pas un service déployable séparément. La classe, le binding `RELAY` et le namespace existant doivent être préservés. Le stockage contient le chiffré, jamais sa clé ; le déchiffrement autorisé appartient au MCP.

Le dossier [contracts](contracts/README.md) maintient les schémas et primitives partagés avec la [passerelle](../sites-bridge/README.md), et les seules fixtures nécessaires aux tests historiques. Le protocole conserve les identités de reçu, garde-fous de publication automatique et décomptes de lots.

## Tests locaux

Depuis `chatgpt-mcp` :

```sh
node --test relay/*.test.mjs
ALFRED_RELAY_MODULE=file://$PWD/relay/worker.mjs node --test relay/contracts/worker/*.test.js
```

Le test de fumée en runtime Wrangler utilise uniquement `relay/tests/local.wrangler.toml`, des données et un secret fictifs, avec `--local` et une écoute loopback. Aucune ressource distante à créer ni déployer. Voir les [workflows GitHub](../../.github/workflows) pour la recette complète.
