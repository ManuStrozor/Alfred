# Plugin privé autonome Alfred (lot 0.16)

Ce dossier est la **source portable du paquet**, séparée du serveur MCP et de l'ancien Site. Il n'installe, ne déploie et n'authentifie rien.

- Construction reproductible (Python 3, bibliothèque standard) : `python3 alfred-mcp-package/build_package.py /tmp/alfred-mcp.zip`.
- Contrôle : `python3 alfred-mcp-package/build_package.py /tmp/alfred-mcp.zip --check` ; tests : `python3 alfred-mcp-package/test_package.py`.
- Seuls `plugin.json`, `mcp.json` et `assets/logo.png` à la racine du ZIP. Le logo est copié octet pour octet de l'icône par défaut Android, sans créer une autre identité.
- MCP distant via Streamable HTTP, OAuth avec DCR, PKCE et découverte des métadonnées ; approbation propriétaire depuis Alfred Android, sans fournisseur d’identité externe ; scopes `alfred:read` et `alfred:propose`. Le paquet ne contient ni clé, ni jeton, ni donnée financière, ni client OAuth prédéfini. Le contrôle local ne vaut pas validation OAuth/endpoint en production.

**Recette obligatoire avant réappairage réel :** mettre à niveau les [services de test fermés](../chatgpt-mcp/UPGRADE-STAGING.md) puis vérifier séparément l'endpoint OAuth/MCP exact, obtenir l'autorisation distincte de création du plugin privé, tester l'installation et le vrai consentement OAuth en Web et Android/Dot, puis une lecture avec un instantané **100 % fictif**. Le logo ou l'affichage du plugin seuls ne prouvent pas le fonctionnement. Conserver l'association historique jusqu'au test complet ; aucune migration de snapshots ni révocation automatique. Réappairer et publier les données réelles seulement volontairement après validation.

L'ancien Site continue d'utiliser les codes `ALFRED1` et son relais historique. Les nouveaux codes `ALFRED2` sont réservés au relais dédié. Le téléphone conserve deux emplacements chiffrés isolés, un seul service choisi à la fois, sans écriture sur les comptes locaux lors du changement de service. Les reçus en attente et les résultats locaux incertains doivent être traités avant la bascule ou la révocation. Un retour à la connexion historique ne révoque pas le nouveau plugin ; leur révocation doit être explicitement demandée, service par service.
