# Relais de publication directe Alfred
Voir [documentation sectorisée](../docs/chatgpt.md). Le Worker dédié et le patch Site v4 sont des candidats isolés, sans déploiement automatique. Le build Android ne déploie ni ce relais ni le Worker bancaire.

- `node --test worker.test.mjs` : contrats (faux stockage DO).
- `wrangler deploy --dry-run` : bundle + binding SQLite.
- Runtime local : `wrangler dev --local --ip 127.0.0.1 --port 8790 --var SITE_SECRET:SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS` puis, autre terminal, `node runtime-check.mjs`. Secret fictif **uniquement local**, ne jamais utiliser en production. Le test ne cible que loopback.
- `site-v4.patch` à appliquer au commit du Site v3 `fdef376adc260535ee80f7e610427657d5169382`. Exécuter `node --test worker/*.test.js && npm run build && npm run validate` dans le checkout du Site. Le patch contient les changements backend, interface et tests isolés.
- Déploiement distinct avec l'autorisation du propriétaire, secret généré en mémoire et transmis uniquement aux interfaces sécurisées de Cloudflare et Sites. Ni token bancaire, ni accès au Worker bancaire, ni données en clair dans le relais.
