# Connexion ChatGPT — instantané volontaire (Android 0.14.2)

## Périmètre et parcours

**Menu → Organisation → Connexion ChatGPT**. Choisir un compte budgétaire EUR éligible, autoriser explicitement l'export, puis choisir l'emplacement du document `alfred-budget.json` dans le sélecteur système Android. L'application n'envoie rien par réseau. Ouvrir le [Site privé Alfred Démo](https://alfred-demo-budget-mcp.levelstrawberry4.chatgpt.site), s'authentifier avec son compte ChatGPT, sélectionner le fichier et vérifier l'aperçu avant de confirmer l'import.

- Un compte sélectionné à la fois (l'import remplace le précédent). Le Site ne reçoit ni nom ni identifiant de compte, IBAN, salaire, opérations, catégories libres, noms de pochettes, identifiants de session ni jetons Enable Banking.
- L'instantané comprend le cycle, le disponible, les réserves, les dépenses du cycle, les segments agrégés du donut, le rythme et le confort. Aucun changement de données, aucun paiement, aucune règle modifiable à distance.
- Un compte caché, exclu ou d'épargne n'est pas proposé. Pour un compte connecté, le dernier solde doit avoir été observé le jour civil Paris. Solde indisponible, période incohérente, nouveau jour civil ou masquage activé : aucun export. La lecture locale actualisée ne déclenche pas de lecture bancaire.
- Le sélecteur système crée le document dans l'emplacement que le propriétaire choisit. Alfred ne crée pas de copie temporaire et ne demande aucune permission générale de stockage. Choisir un emplacement privé : le document reste sensible. Annulation = aucun enregistrement confirmé. Après import, retirer le fichier lorsque inutile.
- Révocation via le bouton de suppression du Site. L'instantané est utilisable seulement jusqu'à minuit Paris et au plus 24 h depuis sa génération, ou jusqu'à suppression ; pas de repli sur la démo si absent. Cette suppression n'efface pas automatiquement le fichier choisi ni les réponses antérieures du chat.

Le Site v2, hébergé via ChatGPT Sites, demeure propriétaire seul et protège les routes par l'identité authentifiée de la plateforme. L'assemblage du plugin emploie trois outils importés en lecture seule (`consulter_budget_importe`, `expliquer_donut_importe`, `simuler_depense_importee`) séparés des trois outils fictifs. L'import effectif du compte réel n'est pas réalisé par les tests ou par un assistant.

## Contrat et implémentation

- [chatGptExport.ts](../mobile/src/data/chatGptExport.ts) projette strictement le résultat de [budgetDistribution](../mobile/src/data/budgetDistribution.ts), [accountDailyBudget / budgetPeriod](../mobile/src/data/dailyBudget.ts) depuis la lecture locale cohérente au moment de la confirmation (cycle partagé, date Paris, entiers centimes signés, reste négatif préservé).
- Contrat v1 : `schema_version`, `devise`, `genere_le` UTC en ISO millisecondes, `jour_budget`, `cycle={debut,fin_exclue,mois,estime}`, `disponible_centimes`, `reserves_centimes`, `depensees_centimes`, `total_donut_centimes`, `jours_restants`, `marge_journaliere_centimes`, `rythme_unite`, `rythme`, `confort`, `repartition=[{regle,centimes,reserves_centimes,depensees_centimes}]`. Centimes bornés à 10^12 en valeur absolue, horizon 1–366 jours. Total = réserves + dépenses + max(0, disponible). Les valeurs connues nulles ne sont pas confondues avec une absence de référence. Le Site valide strictement ce format et le consentement avant stockage.
- [ChatGptConnector.tsx](../mobile/src/design/ChatGptConnector.tsx) : choix, avertissement, confirmation, résultat du fichier et lien de suppression. [AlfredExportPackage.java](../mobile/native/export/AlfredExportPackage.java) et son [plugin Expo](../mobile/plugins/withAlfredExport.js) : Android ACTION_CREATE_DOCUMENT, absence de copie temporaire, validation du jour civil avant écriture, aucun transport réseau.
- Aucun changement des migrations SQLite, règles budgétaires, Worker bancaire ou GAS.

## Limites et étapes suivantes

MVP **manuel**, pas une connexion permanente ni une synchronisation en arrière-plan. La session du Site privé appartient au navigateur authentifié ; sa création ne donne pas une autorisation à l'application Android. Ne jamais utiliser un jeton de contournement de session comme identifiant de production. Une future passerelle distincte et authentifiée (appairage révocable, jetons de portée limitée, expiration, aucun accès au Worker bancaire) demande validation préalable. Voir [étude connecteur IA](parcours/connecteur-ia.md) pour les commandes, les périmètres et les invariants.

[Tests dédiés](../mobile/tests/release-0142.test.mjs) : contrat minimal, confidentialité, cohérence des cents, comptes inéligibles, date et données provisoires/confirmées, raccordement natif. Recette : APK signée sur Android, données fictives, exporter puis choisir un fichier; annuler, passer minuit, activer le masquage, supprimer le snapshot sur le Site. Les tests Node n'exécutent pas l'interface Android ni la session ChatGPT du propriétaire.
