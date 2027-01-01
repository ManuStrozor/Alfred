# Relais chiffré Alfred — module partagé

Le seul déploiement de ce module est `alfred-mcp-relay`, déclaré dans [`chatgpt-mcp/relay.wrangler.toml`](../chatgpt-mcp/relay.wrangler.toml). L’ancien Worker `alfred-chatgpt-relay` et son Durable Object ont été supprimés ; ne pas les recréer. Le relais n’a ni clé de déchiffrement des instantanés ni accès bancaire. Le Worker `alfred` bancaire est distinct.

- Depuis la racine : `node --test chatgpt-relay/*.test.mjs` (contrats, faux stockage DO).
- Depuis `chatgpt-relay` : `wrangler deploy --config ../chatgpt-mcp/relay.wrangler.toml --dry-run` (compilation uniquement) ; `wrangler dev --config ../chatgpt-mcp/relay.wrangler.toml --local --ip 127.0.0.1 --port 8790 --var SITE_SECRET:SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS`, puis `node runtime-check.mjs` dans un autre terminal. Secret fictif strictement local, aucun appel de production.
- `site-v5/worker` contient les contrats de validation et de chiffrement réutilisés par le MCP ; les tests historiques démontrent la non-régression de ces modules. Aucun script de construction de l'ancien Site n'est maintenu.
- Pour le contrat courant de la seule intégration : [MCP Alfred](../chatgpt-mcp/README.md) et [passerelle](../chatgpt-mcp/sites-bridge/README.md). Toute évolution de production exige son propre accord explicite et les liaisons/secrets actuels préservés.

- Le contrat 0.16.2 ajoute au transport de commande individuel inchangé des lots chiffrés comptés (2–100 éléments, 60 000 caractères base64url) et l'identité de reçu `count/applied`. Un reçu non compté ne peut clore un lot ; décompte divergent ou statut incohérent refusés. L'expiration, une supersession et un résultat inconnu portent `applied:null`, jamais zéro inventé. Le stockage conserve le résultat tardif authentifié sans changer une nouvelle demande. Aucun changement de schéma/ressource ; conserver le même DO. Ordre de mise en service : relais avant MCP puis Site/Android.
