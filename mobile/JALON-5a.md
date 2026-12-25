# J5a | Synchroniser un relevé fictif sans doublons

Mise à jour de J4e validé (d8b286e). Installer par-dessus, sans désinstaller.
Depuis **Mes comptes → Tester la banque fictive**, les montants sont isolés dans une deuxième base SQLite et n’entrent pas dans le budget personnel. Aucun accès bancaire réel, identifiant, URL fournisseur ni mouvement d’argent.

1. Autoriser la lecture fictive, puis synchroniser le relevé. La banque affiche **930 €** déjà nets des deux paiements de 40 € (Carrefour) et 30 € (Freebox). La démo fournit une pochette Courses de 200 € : il reste **160 €** dedans, **770 €** hors pochette. Le classement reconnaît le commerçant ou la catégorie, sur le compte concerné.
2. Resynchroniser : **0 nouvelle opération**, mêmes soldes. Retirer Carrefour de Courses, actualiser : le choix local reste, sans nouveau débit. Reclasser Carrefour dans Courses.
3. Simuler un nouvel achat : **910 €**, dont **140 €** dans Courses, **770 €** hors pochette, trois opérations. Resynchroniser : mêmes chiffres.
4. Simuler une panne : la dernière synchronisation réussie reste datée et les soldes ne changent pas. Révoquer, fermer et rouvrir : données conservées et lecture désactivée. Réautoriser et synchroniser : aucune copie.
5. Pour recommencer, « Effacer uniquement la démo », puis confirmer. Les comptes manuels n’ont jamais été modifiés.

Le jour comptable du relevé est fixé à l’activation, pour garder les opérations stables ; l’heure de la dernière lecture réussie est distincte. Un relevé incohérent ne remplace jamais le dernier bon état. L’APK arm64 est une préversion, pas une connexion à une banque. Aucun sous-jalon suivant avant le retour sur téléphone.
