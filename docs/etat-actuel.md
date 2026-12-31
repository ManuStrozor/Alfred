# Alfred — état actuel vérifié

Dernière vérification : **31 décembre 2026**. Cette fiche est l’unique tableau de bord des versions et preuves de livraison ; le reste de la documentation décrit les contrats, pas l’état de CI. Les agents doivent vérifier GitHub avant toute annonce nouvelle.

| Élément | État vérifié |
|---|---|
| Android | **0.15.0**, versionCode **76** ; livré et installé |
| Source binaire exacte | [30a5d73b](https://github.com/ManuStrozor/Alfred/commit/30a5d73b270161052cfd1005aed63c43596f7704) ; branche cumulative `android/alfred-build`. Des commits documentaires ultérieurs ne changent pas le binaire. |
| CI officielle non signée | [Run 94](https://github.com/ManuStrozor/Alfred/actions/runs/52859708272) : réussite ; release `apk-alfred-0.15.0-94`. SHA256 APK non signée : `c5e170e3d49ead765708decb246980eb6e019c79ca018cbe5b8d365b02dee52f`. |
| Signature protégée et publication | [Run 57](https://github.com/ManuStrozor/Alfred/actions/runs/52867840712) : réussite après approbation. [APK signée](https://github.com/ManuStrozor/Alfred/releases/download/apk-alfred-signed-0.15.0-57/Alfred-0.15.0.apk), tag `apk-alfred-signed-0.15.0-57`, SHA256 `1231d571e4768e18743a290c5283c13f24d91542e09327ad9504fe89638ef7e5`. |
| Worker bancaire | Version **0.12.3**, inchangée pour cette release. Lecture des comptes AIS exclusivement. |
| Relais dédié ChatGPT | V2 déployé ; [run de déploiement](https://github.com/ManuStrozor/Alfred/actions/runs/52858753513), sans changement du Worker bancaire. |
| Site/plugin privé | V5 déployé ; découverte des **12 outils** vérifiée dans ChatGPT. |

## Ce qui est livré

- Android local-first : moteur de budget, SQLite, paie-à-paie, poches/provisions virtuelles, comptes bancaires en lecture, opérations BOOK et PDNG vérifiées, analyses et prévisions, widget Donut natif.
- Connecteur ChatGPT v2 : instantané enrichi publié volontairement, lecture du dernier instantané tant que l'association reste valide ; propositions d'actions locales typées, une à la fois, confirmation explicite sur téléphone. Voir [contrat canonique](chatgpt.md).
- Correctifs 0.15.0 : reprise SQLite lors d'une erreur native de handle, sans effacement de données ; dépenses mensuelles des pochettes créées après la paie limitées au cycle approprié. Voir [stockage](donnees.md) et [budget](budget.md).

## Preuves et réserves

- **CI :** 324 tests mobile, 39 tests Worker/adaptateur bancaire, 6 relais, 19 Site ; vérification de type, vecteurs Java/WebCrypto et runtime Cloudflare. Tests exclusivement synthétiques.
- **Émulateur Android :** [recette hors production](https://github.com/ManuStrozor/Alfred/actions/runs/52862758826) réussie. Quatre erreurs SQLite natives injectées, récupération et persistance ; association fictive, publication chiffrée, refus puis confirmation d'une modification locale, nouvelle publication volontaire. Les échecs intermédiaires de la fixture de saisie n'étaient pas un échec du build officiel.
- **Téléphone / site de production :** installation, publication enrichie, lecture détaillée et première classification confirmée avec accusé de réception appliqué ont été vérifiées par l'utilisation du propriétaire. La confirmation ne rafraîchit pas les données lues : republier volontairement pour voir le nouvel état. Les autres commandes, la révocation et les parcours tactiles sur le téléphone ne sont pas exhaustivement vérifiés.
- **Banque :** pas de nouvel essai bancaire ni de donnée financière réelle utilisée dans CI, pas de prétention de précision universelle des données fournisseur ; la disponibilité dépend du consentement et des champs transmis.

## Suite

La prochaine étape décidée est un lot de consolidation avant les fonctionnalités : audit de stabilité, architecture, code mort, performance, données, sécurité, régression et documentation. Aucun développement de cette étape n'est lancé sans feu vert explicite. Voir [roadmap](roadmap.md). La présente fiche est un état documenté, pas une preuve d’absence de bug.
