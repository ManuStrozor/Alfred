# Alfred

**A**utomated **L**ocal **F**inance **R**adar & **E**xpense **D**ashboard.

Application Android personnelle de gestion budgétaire, local-first. Alfred calcule le disponible, les réserves en pochettes, les échéances et les prévisions à partir du registre local SQLite. Il importe les données bancaires en lecture seule et permet, sur consentement, de partager un instantané chiffré avec ChatGPT. Aucun paiement ni virement bancaire n’est possible depuis Alfred.

## Organisation

| Dossier | Responsabilité |
|---|---|
| [mobile/](mobile/) | Application Expo / React Native, stockage SQLite, moteur métier et tests Android |
| [bank-worker/](bank-worker/) | Alfred Bank, connexion Enable Banking AIS en lecture seule |
| [chatgpt-mcp/](chatgpt-mcp/) | Alfred MCP, publication chiffrée, autorisation et passerelle privée ChatGPT |
| [docs/](docs/) | Documentation de référence par domaine |

[Documentation complète](index.md) · [État réel de production et APK signée](docs/etat-actuel.md) · [Architecture](docs/architecture.md) · [Qualité et livraison](docs/livraison.md)

Le développement est intégré sur `main`. Les branches `alfred-bank` et `alfred-mcp` déclenchent les déploiements Cloudflare respectifs, uniquement après autorisation ; la branche `alfred-signing` demande la signature Android protégée. Ne pas modifier les données locales du propriétaire ni exposer de secrets. L’historique des anciennes générations demeure dans Git ([archives](docs/historique.md)).
