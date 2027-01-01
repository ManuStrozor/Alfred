# Contrats partagés provenant du Site v5 historique

Ces fichiers JavaScript fournissent les schémas outils, validation et primitives cryptographiques importés par le MCP indépendant et ses tests. Les tests de compatibilité historiques préservent les invariants de l'intégration. Le Site historique est supprimé : **ce dossier n'est pas un Site à déployer**. Les deux SQL dans `drizzle/` restent uniquement comme fixtures SQLite des tests historiques ; les scripts de build et artefacts sont archivés dans Git. Seule la [passerelle Alfred Sites](../../chatgpt-mcp/sites-bridge/README.md) peut être déployée sur autorisation distincte ; elle réutilise ces contrats.

Depuis la racine : `ALFRED_RELAY_MODULE=file://$PWD/chatgpt-relay/worker.mjs node --test chatgpt-relay/site-v5/worker/*.test.js` (fixtures, aucun compte ni secret réel).
