# Alfred — état actuel

Dernière vérification : **2 janvier 2027**. Cette fiche décrit la production vérifiée et les validations encore ouvertes. Voir les [fiches métier](../index.md) et la [feuille de route](roadmap.md).

## Production

- **Android 0.16.15** (code 101) : [APK signée](https://github.com/ManuStrozor/Alfred/releases/tag/apk-alfred-signed-0.16.15-82), certificat historique, intégrité et provenance vérifiés. Source `6a5472353e4243e0c0975c89bba3507c4f56d863`, SHA256 `b78129abfe10105144ab6759025ddd40c2b1f6b306e12d5da638f179b56f45e3`. Filtres de classement du relevé, règles automatiques clarifiées et consultation des correspondances en lecture seule, impact des pochettes avant enregistrement. Installation et validation réelle à confirmer. Aucun service modifié.
- **Alfred Bank** : service bancaire AIS en lecture seule ; renommage en place et déploiement GitHub–Cloudflare réussis. Stockage bancaire conservé ; synchronisation réelle des deux comptes confirmée sur Android. Correction générale des chemins de logos déployée sur la révision `6a430419c3b13798886947ec0cf87bac70a9092a` ; build Cloudflare réussi, association Android publique vérifiée et racine fermée. Aucun changement de connexion.
- **Alfred MCP** : stockage chiffré intégré au service ; ancien relais retiré. MCP et passerelle privée mis à jour pour le parcours 0.16.8, sans nouveau service. Build Cloudflare réussi, liens Android vérifiés en HTTP 200, publication Site réussie ; correctif du premier bouton déployé, passerelle 0.16.9 publiée avec retour explicite. L’ancienne connexion doit être renouvelée ; validation sur téléphone en attente. Les droits de proposition dépendent du consentement sur le téléphone. Contrat sélectif MCP 0.16.14 déployé sur la révision `64933b605d14c320371c1e87879e8d8dbbe275a4` ; build Cloudflare réussi, découverte OAuth et association Android HTTP 200, accès MCP non authentifié HTTP 401. Le connecteur de recette n'est pas appairé à cet environnement ; test réel de la nouvelle publication sur téléphone encore nécessaire. Aucune modification du Site ou de Bank.
- **Livraison Workers** : dépôt unique, branches `alfred-bank` et `alfred-mcp` dédiées pour chaque Worker et builds d’aperçu désactivés. Tout push de production requiert le Go explicite du propriétaire. La branche `main` est l'intégration commune ; `alfred-signing` est dédiée au workflow de signature sous approbation protégée.

## Candidat Android / MCP 0.16.16

Code Android 102 ; MCP 0.16.16. Icônes/menu et sélection des règles ; échéanciers autorisés via MCP ; synchronisation sur notification bancaire (permission distincte) et actualisation optionnelle du partage en arrière-plan, planification locale Android. 642 tests Android et typage, 20 MCP, 44 Bank, 4 activation et contrats historiques réussis ; prébuild Expo et contrôles natifs de manifeste vérifiés. Échéanciers revus indépendamment et automatisations testées sur fixtures ; pas d’émulation Android réelle ni d’appel bancaire réel. [Compilation officielle #123](https://github.com/ManuStrozor/Alfred/actions/runs/53357746688) et [CI MCP #34](https://github.com/ManuStrozor/Alfred/actions/runs/53357746687) réussies ; manifeste final vérifié sans permissions excessives. Source `5aa76925e3589aee0e4658d61dc61201f9a92fb5`, [binaire non signé](https://github.com/ManuStrozor/Alfred/releases/tag/apk-alfred-0.16.16-123), SHA256 `84d30c797957b2a142f26fc725f31a83ca21f3959a2cff1cce1a3012466f7453` vérifié après téléchargement. Déploiement MCP et passerelle, signature et validation physique restent à autoriser/confirmer. Bank inchangé.

## Vérifié et à confirmer

- 612 tests Android et typage, 20 MCP, 44 Bank, 4 activation et contrats historiques verts ; 300 comparaisons différentielles du donut identiques à la 0.16.14. [Compilation #122](https://github.com/ManuStrozor/Alfred/actions/runs/53350485589), [MCP CI #33](https://github.com/ManuStrozor/Alfred/actions/runs/53350486688) et [signature #82](https://github.com/ManuStrozor/Alfred/actions/runs/53351724023) vérifiées, binaire signé téléchargé concordant avec SHA256 de GitHub et fichier de contrôle.
- 0.16.15 : valider sur téléphone les filtres À classer et Sans catégorie, les correspondances en lecture seule, la concordance de l'aperçu avec le disponible après sauvegarde. Aucun changement de données ou de service imposé pour tester.
- Partage sélectif 0.16.14 (2 048 combinaisons synthétiques et 96 anciens documents comparés octet pour octet) : valider sur téléphone le changement de familles, le remplacement confirmé de la publication et les lectures MCP (non partagé / vide), sans élargir les autorisations. Le connecteur de recette actuel n’est pas appairé.
- Rapprochement rétroactif et cohérence du disponible et du rythme confirmés.
- Catalogue : fluidité 0.16.12 confirmée sur téléphone. Les 116 URL et miniatures du catalogue public français des particuliers sont validées avec les deux contrôles corrigés ; 114 banques affichables hors connexions déjà présentes. Reste à tester le rendu 0.16.13 sur téléphone.
- Restent à confirmer sur téléphone : autres parcours du lot 0.16.10, finalisation de la connexion ChatGPT introduite en 0.16.9 (0.16.8 avait nécessité l'association manuelle), transitions avec/sans ombres, gestes de réorganisation et fermeture, première notification réelle d’échéance.
- Échéanciers MCP intégrés au candidat 0.16.16 ; ancien candidat 0.16.6 abandonné.

## Organisation du dépôt

Le nettoyage de `main` conserve le code et les tests nécessaires, regroupe les modules du relais dans `chatgpt-mcp/` et archive la génération Web ainsi que les anciennes fiches dans Git. Les branches de production ont ensuite été alignées sur le même contenu et les deux builds Cloudflare vérifiés. La branche de signature ne contient que son circuit protégé et sa documentation. Les Workers de production suivent leurs branches propres, alignées sur les sources autorisées et vérifiées.

## Historique

Les versions, compilations et signatures passées restent dans [GitHub Releases](https://github.com/ManuStrozor/Alfred/releases), [Actions](https://github.com/ManuStrozor/Alfred/actions) et [l’historique Git](https://github.com/ManuStrozor/Alfred/commits/main/). Après chaque livraison, remplacer l’état courant sans ajouter de chronique.
