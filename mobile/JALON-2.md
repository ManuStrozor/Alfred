# Jalon 2 : mes comptes et leurs pochettes
Manu a confirmé le test du jalon 1 le 24 décembre 2026 (« Test ok, on continue ! »). Base : branche android/jalon-1 à 446ce5f, APK J1 0.2.1. Le jalon 2 étend uniquement le shell testé ; aucun écran de transaction, virement, import ou banque n’est ajouté.

## Test sur téléphone, connecté
1. Installer Alfred J2 en mise à jour de J1, sans désinstaller. Identifiant et base SQLite conservés. Une installation neuve démarre vide.
2. Sur un compte A à 1 000 €, fixer la réserve « Réserve » à 200 €. Ajouter B à 400 €, créer une autre pochette « Réserve » sur B et la fixer à 100 €.
3. Choisir A puis B : les comptes affichent respectivement réel/réservé/disponible = 1 000/200/800 et 400/100/300. Total euros : 1 400/300/1 100.
4. Mettre la pochette de B à 500 €. L’avertissement permet de confirmer : B = 400/500/−100, A reste inchangé et total = 1 400/700/700. Remettre B à 100 €, fermer complètement Alfred et rouvrir normalement. Les montants ne doivent pas changer.
5. Les réservations sont locales et virtuelles : pas d’écriture de transaction ou de transfert, pas de banque réelle. Les tests hors connexion sont reportés.

Les calculs sont en centimes et le périmètre est l’euro ; les devises hors périmètre ne sont pas incluses. Une ancienne pochette non rattachée n’est comptée qu’une fois, sur le compte principal. Le workflow du jalon vérifie la signature de l’APK de référence, l’identité Android et l’augmentation du versionCode avant publication de l’APK de test. L’essai réel sur téléphone et l’acceptation par Manu restent nécessaires avant le jalon suivant.

Validation sur téléphone confirmée par Manu le 25 décembre 2026 (« Validé ! On continue »).
