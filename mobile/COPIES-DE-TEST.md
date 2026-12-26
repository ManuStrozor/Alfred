# Alfred 0.4.5 : copies temporaires, sans mouvement bancaire

Après mise à jour par-dessus la version signée 0.4.4, ouvrir **Voir les dépenses** d’un compte, puis **Copie de test** sur une opération déjà confirmée (par exemple un loyer). La date est préremplie avec aujourd’hui ; elle peut être modifiée jusqu’à aujourd’hui. Les crédits et lignes neutres figurent dans **Voir les autres transactions**.

La copie locale indépendante garde le libellé et le montant signé. Elle n’hérite ni d’une référence bancaire ni d’une ancienne affectation. Le rapprochement automatique est rejoué comme sur l’import. Si plusieurs pochettes correspondent, choisir manuellement dans la simulation. Une copie est clairement marquée FICTIVE et peut être supprimée seule.

**Simulation · copies de test** donne le solde simulé, l’argent réservé et le reste libre simulés, ainsi que l’évolution des pochettes affectées. Exemple inventé : solde réel de 1 000 €, pochette Loyer de 500 €, copie d’un débit de 400 € → solde simulé 600 €, Loyer 100 €, reste libre 500 €. Les chiffres réels restent 1 000/500/500. L’effet est cumulatif quand plusieurs copies sont présentes ; aucune copie ne rejoint le relevé réellement importé, ni la paie, ni la prévision réelle. À la suppression, la simulation se recalcule sans modifier le budget.

La table SQLite dédiée est additive et préserve toute la base antérieure. Ne pas désinstaller l’APK 0.4.4 ; rester connecté lors des essais. Cette version ne nécessite ni modification du Worker ni nouvelle autorisation bancaire. L’essai réel de rapprochement à la prochaine opération confirmée reste distinct ; aucune transaction réelle n’est déclenchée pour ce test.
