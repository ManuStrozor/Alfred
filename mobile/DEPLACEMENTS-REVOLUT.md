# Alfred 0.4.6 : déplacements entre compte et pochettes Revolut

Mettre à jour la version 0.4.5 sans la désinstaller. Dans l'historique du compte Revolut, **Ignorer : déplacement de pochette** permet de confirmer qu'une opération est un mouvement interne et non une vraie dépense, un prélèvement ou un virement externe. Elle disparaît des dépenses/crédits et du rapprochement des pochettes, mais le mouvement reste conservé localement pour la continuité et la vérification du solde. Une restauration individuelle est toujours possible dans **Voir les déplacements ignorés**. Une règle de libellé exact et de sens peut être volontairement créée sur une ligne identifiée ; les libellés trop génériques sont refusés.

## Filtre facultatif To EUR

Le code bancaire générique TRANSFER n'est pas une preuve d'un mouvement de pochette : la documentation Open Banking de Revolut l'emploie également pour les virements externes. Enable Banking expose des métadonnées facultatives, mais les documents ne publient pas de code spécifique Pocket. Le motif de libellé observé `To EUR` n'est donc pas pris comme une vérité bancaire universelle.

Dans Alfred, sélectionner le compte Revolut, puis **Ignorer les débits commençant par To EUR…**. Le filtre est désactivé tant que l'utilisateur n'a pas vérifié l'aperçu et confirmé. L'aperçu énumère les lignes concernées. Le filtre ne s'applique qu'aux débits de ce compte Revolut et à la frontière précise du préfixe (espace ou ponctuation, pas `To EURO` ni `To EURUSD`). Aucune règle pour les crédits ou `From EUR` n'est présumée. Certains changes ou vrais virements pourraient avoir un libellé similaire : restaurer l'exception si besoin. La désactivation de la règle restaure les exclusions automatiques qu'elle avait créées, pas les exclusions manuelles ; les restaurations individuelles sont protégées.

La synchronisation continue d'utiliser l'ensemble des mouvements comme preuve de solde, références et recouvrement, y compris si un établissement fournit uniquement le solde comptabilisé. Aucun nouveau fournisseur, aucun changement de Worker et aucun appel bancaire nécessaire pour classer les lignes présentes.

Sources officielles : https://developer.revolut.com/docs/api/open-banking ; https://enablebanking.com/docs/api/reference/
