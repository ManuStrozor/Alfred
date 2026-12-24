---
name: alfred-android
description: Planifier, réaliser après accord ou vérifier une fonctionnalité de la migration Android du projet Alfred de ManuStrozor. Utiliser pour un inventaire de parité, un jalon budgétaire ou une revue APK ; ne pas appliquer à d’autres projets.
---

# Alfred : prouver le comportement avant d’habiller l’écran

En mode **plan**, ne modifier ni code, ni branche, ni déploiement. Lire [la feuille de route](references/ROADMAP.md) comme proposition et non comme autorisation. Pour chaque mandat indiquer jalon, périmètre, révision étudiée et livrable. Respecter les décisions plus récentes de Manu. Ne pas importer de préférences d’autres projets.

1. Lire README.md, mobile/README.md, les modules et tests concernés et les consignes du dépôt. Inventorier les parcours GAS et les comparer au comportement Android, pas au nombre d’écrans. Pour chaque parcours : preuve source, attendu, présent/partiel/absent/inconnu, reproduction avec données fictives, prochain verdict. Une absence de preuve ne signifie pas que la fonction manque.
2. Choisir **une seule action utilisateur de bout en bout**. Donner sa valeur, ses exclusions, un exemple chiffré, ses cas limites, une procédure de test sur téléphone et une condition d’arrêt. Faire approuver le plan avant de coder. Conserver les parties existantes qui fonctionnent ; un écran minimal n’autorise pas de supprimer les données ou les autres fonctions.
3. En mode réalisation autorisé, tester d’abord le calcul, ensuite la persistance SQLite et les migrations, enfin l’action sur Android. Centimes entiers, comptes identifiés et devises explicites ; ne jamais additionner des devises sans politique convenue. Distinguer solde constaté, argent réservé et prévision. Une réservation n’est ni un virement bancaire ni une dépense. Une opération réelle ne doit pas compter aussi comme charge prévue.
4. Employer uniquement des exemples synthétiques. Ne jamais copier les relevés, numéros de compte ou jetons du propriétaire. Ne pas connecter de banque réelle pour tester une interface. Utiliser des adaptateurs simulés puis un bac à sable autorisé. Aucun secret fournisseur embarqué ; synchronisation en lecture seule, consentement révocable.
5. Contrôler tests ciblés, suite de régression et typage. Noter version, commandes, résultats et ce qui n’a pas été exécuté. Tester installation, fermeture/réouverture et mode hors ligne sur APK de test ; distinguer export réussi, APK produit et essai réel. Ne pas prétendre avoir testé le téléphone de Manu. Ne pas changer GAS, publier ou avancer au jalon suivant sans accord correspondant.
6. Si plusieurs modèles interviennent : transmettre à chacun le même périmètre, cas chiffré et référence ; séparer inventaire, proposition et contre-vérification quand cela apporte une preuve. Un responsable consolide les contradictions par preuve ou les laisse ouvertes. Livrer : « testé / non testé / à décider / prochain geste de Manu ». 
