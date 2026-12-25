# Alfred J5b · sonde du serveur, pas une APK

**But.** Vérifier avec le véritable service de test Enable Banking qu’un consentement en lecture seule permet de lire deux fois le même relevé fictif, puis de révoquer la session. Cette préparation n’ouvre aucune banque dans Alfred, et ne modifie ni les données personnelles du budget ni le projet Apps Script.

**État.** Tests de contrat sur des réponses simulées et retour HTTP sur loopback. Aucune session *fournisseur* ouverte ou validée à la livraison de ce code. La démonstration J5a n’est pas ce test. J5b ne doit pas être marqué validé ni présenté sur téléphone comme une connexion opérationnelle avant un vrai essai.

## Essayer la préparation sans compte fournisseur

Node 22+ ; aucune dépendance nouvelle. Depuis la racine :

    node --test sandbox/enable-banking/adapter.test.mjs

Le dernier test lance temporairement le serveur de retour sur la boucle locale, parcourt un refus pour mauvais état, un retour correct, deux lectures paginées et une révocation. Le transport vers le fournisseur y est injecté : ce test n’émet aucun appel bancaire.

## Essai avec une application de test déjà autorisée

1. **Uniquement après accord** : disposer d’une application marquée **SANDBOX**, avec service **AIS**, autorisée pour la France et le retour exact `http://127.0.0.1:38765/alfred/sandbox/callback`. L’adresse est celle de cette sonde locale sur l’ordinateur où s’ouvre le navigateur. Ce n’est pas l’adresse d’un service Android. Si la console impose HTTPS, ne pas désactiver les vérifications : prévoir le retour HTTPS du serveur de test.
2. Configurer **Mock ASPSP** côté fournisseur avec un jeu de données entièrement inventé comportant un compte en EUR ou DKK. [Documentation et exemple synthétique du fournisseur](https://enablebanking.com/docs/api/sandbox/). Ne pas exporter de vrai relevé. Un solde DKK n’est jamais converti ni additionné aux euros du budget. Pour les opérations : identifiants stables `entry_reference`, date comptable et montant dans la devise du compte sont exigés.
3. Sur l’hôte de confiance uniquement, définir `ALFRED_EB_SANDBOX_ID` et `ALFRED_EB_SANDBOX_PEM_FILE` (chemin privé **hors dépôt**, permission de lecture restreinte). Ne jamais mettre de clé dans une conversation, une URL, une APK ou un secret EXPO_PUBLIC. Ne pas réutiliser celle de l’application historique.
4. Lancer `node sandbox/enable-banking/probe.mjs`, puis ouvrir l’URL affichée sur la même machine. Consentir à lire **seulement** la banque fictive. Le retour est dédié au processus en cours, limité à dix minutes et consommé une seule fois.
5. La sonde compare les deux relevés, affiche uniquement la devise, le solde de test et le nombre d’opérations, puis supprime la session distante. Si le fournisseur refuse la révocation ou si la machine s’arrête brutalement, la révocation n’est pas confirmée ; vérifier dans le portail. L’accès demandé est limité à 24 heures. Aucune persistance dans le budget.

## Protections et limites

- Appels sortants uniquement vers l’API officielle, sans suivre les redirections. En cas d’application inactive, de production, de callback incorrect ou d’absence de **Mock ASPSP FR**, arrêt avant consentement. Aucun chemin d’initiation de paiement.
- Pas de surnoms de comptes réels, d’IBAN, de mot de passe utilisateur ou de données du budget. Le contrat local utilise seulement clé de transaction, date, devise et montant ; l’identifiant de session reste en mémoire côté serveur.
- Lecture des opérations comptabilisées par pages ; somme en unités mineures, signe explicite, doublons stricts. Pas d’ajout du relevé au solde fourni. En cas d’échec/ambiguïté le dernier résultat complet reste intact, sans le présenter comme une nouvelle synchro.
- La sonde est **mono-utilisateur et loopback**, pas un backend Internet à publier tel quel. Pour le parcours Android restent à confirmer l’hôte HTTPS, l’authentification/appairage de chaque appareil, le stockage protégé des sessions, puis un essai du consentement → retour → double lecture → révocation sur le vrai sandbox. Ni service hébergé ni compte fournisseur créés par ce changement.

API : [démarrage officiel](https://enablebanking.com/docs/api/quick-start/) · [référence technique](https://enablebanking.com/docs/api/reference/).
