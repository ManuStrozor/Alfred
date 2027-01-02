# Contrats partagés et fixtures de compatibilité

Les fichiers `worker/index.js` et `worker/rich.js` fournissent les schémas outils, validation et primitives cryptographiques importés par le MCP et la passerelle. Les tests de compatibilité historiques préservent les invariants de l'intégration. L'ancien gestionnaire de Site est conservé comme fixture de tests ; **ce dossier n'est pas un Site à déployer**. Les deux SQL dans `drizzle/` restent uniquement pour les fixtures SQLite. La seule [passerelle Alfred Sites](../../sites-bridge/README.md) déployable réutilise ces contrats.

Depuis `chatgpt-mcp` : `ALFRED_RELAY_MODULE=file://$PWD/relay/worker.mjs node --test relay/contracts/worker/*.test.js` (fixtures, aucun compte ni secret réel).
