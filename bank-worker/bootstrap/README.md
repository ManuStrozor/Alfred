# Initialisation Cloudflare depuis GitHub, sans PC

Le Worker temporaire **alfred** existe déjà dans le compte personnel. Il renvoie 401 sur toutes les requêtes. Les journaux sont désactivés et aucun secret n'est inscrit.

1. Dans GitHub, ouvre [Settings → Environments](https://github.com/ManuStrozor/Alfred/settings/environments). Crée un environnement `alfred-bootstrap`. Dans Deployment branches and tags, sélectionne uniquement la branche `android/alfred-worker-bootstrap`. Tu peux aussi exiger ton approbation si ton forfait l'autorise. Ne mets aucun jeton dans le code ou les secrets généraux du dépôt.
2. Dans cet environnement, ajoute une variable `CF_ALFRED_ACCOUNT_ID` avec l'identifiant de ton compte Cloudflare (visible dans Workers et Pages, non secret, 32 caractères).
3. Dans les [réglages du seul Worker alfred](https://dash.cloudflare.com/?to=/:account/workers/services/view/alfred/production/settings#builds), rubrique Compilations, **Jeton API pour CI/CD externe → Créer le jeton**. Vérifie avant de créer qu'il ne permet le déploiement que de ce Worker. Ne crée pas de jeton global. Réserve-le à ce déploiement et conserve-le le temps des étapes suivantes.
4. Retourne dans GitHub → l'environnement alfred-bootstrap → **Environment secrets → Add secret**. Nom `CF_ALFRED_DEPLOY_TOKEN`. Colle le jeton directement là, jamais dans le chat. Ce workflow attend une autorisation explicite sous la forme d'un commit ajoutant `bank-worker/bootstrap/autorisation.txt` sur sa branche dédiée ; il ne se lance pas sur main et n'exécute pas de code bancaire réel. Dis simplement « jeton prêt, lance ».
5. Le workflow vérifie le Worker et ses liaisons vides, déploie le code épinglé au commit 73c15f1dbf9a99c61ab3a9f61b309ccefecb4f3b et son Durable Object SQLite, puis teste le refus 401. Aucun autre service Cloudflare n'est modifié. Si la permission limitée est refusée par Wrangler, ne l'élargis pas ; la procédure s'arrête.
6. Dès confirmation, révoque le jeton dans Cloudflare puis supprime le secret temporaire GitHub. Les variables de chiffrement, d'appairage et de banque seront ajoutées ensuite uniquement par toi, dans une interface sécurisée. Ne publie aucune clé dans GitHub.

Pas de déploiement continu, pas d'abonnement, pas de banque ni de signature Android dans ce workflow.
