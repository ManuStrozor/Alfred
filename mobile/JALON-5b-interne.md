# J5b interne : une autorisation expire pendant la lecture
Dans « Tester la banque fictive », le scénario ne demande aucun identifiant et ne modifie aucun compte manuel. L'APK garde le package et la base de démonstration J5a.
1. Autoriser puis synchroniser si aucun relevé n'est affiché. Noter le solde, le nombre d'opérations et la date du dernier relevé. Sur une démo neuve : 930 €, 2 opérations.
2. « Tester une expiration en cours de relevé » : l'achat de 20 € arrive en première page ; la deuxième page refuse la lecture. Le solde, les opérations et la date restent identiques. L'autorisation est expirée.
3. « Réautoriser la lecture fictive », puis « Synchroniser le relevé ». Un seul achat de 20 € est ajouté. Sans classement personnalisé : 910 € de solde, 140 € sur Courses, 770 € hors pochette. Si la démo était déjà à 910 €, le nouveau solde est 890 €.
4. Synchroniser encore : aucune nouvelle opération. Pour recommencer depuis le premier relevé, effacer uniquement la démo ; ce n'est pas nécessaire pour installer la mise à jour.

La démo et l'adaptateur serveur valident les pages avant de publier le relevé. Les réponses et le consentement sont fictifs : ni appel fournisseur, ni validation d'une banque, ni identifiant réel. Le scénario peut se jouer sur un téléphone connecté, sans couper le réseau.
