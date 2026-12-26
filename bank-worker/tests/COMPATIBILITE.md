# Régression Cloudflare : mode de redirection strict

Le runtime du Worker `alfred` reste à la date `2026-03-01`. Sur cette date, le mode `redirect: 'error'` doit être activé via `fetch_redirect_error`. Sans ce flag, la requête est rejetée avant son envoi et le serveur retourne 422 UNAVAILABLE. La modification du flag est limitée à Alfred et ne requiert ni nouvelle clé ni changement du Durable Object.

Test reproductible avec le moteur officiel et un faux fournisseur entièrement local, clés RSA synthétiques générées en mémoire :

```sh
cd bank-worker
npx --yes --package workerd@1.20261223.1 workerd test tests/workerd-compat.capnp
```

Attendu : avant, 422 sans contact fournisseur ; après, 200 et deux requêtes simulées ; une redirection 302 reste refusée sans transmettre l'autorisation à sa destination. Aucune connexion externe. Vérifier séparément la réponse anonyme 401 sur le service publié; ne pas récupérer les données bancaires dans les tests automatisés.

Référence : https://developers.cloudflare.com/workers/configuration/compatibility-flags/#reject-redirects-in-fetch
