# Alfred J1 — test Android
Cette branche démarre via jalon1.js, sans le routeur, le tableau de bord historique, les exemples préchargés ni connexion bancaire. Le paquet Android fr.manu.alfred.jalon1 et sa base séparée n'écrasent pas l'application de référence. Les anciens écrans demeurent dans le dépôt. Un compte et une pochette, en euros.

1. En restant connecté, ouvrir **Alfred J1** : aucun compte prérempli. Nommer A le compte et saisir 1 000 € de solde d'ouverture.
2. Créer une pochette puis saisir **250** comme montant final : réel 1 000, réservé 250, disponible 750 €.
3. Remplacer par **200** (pas −50) : les chiffres deviennent 1 000 / 200 / 800 €. Fermer complètement puis rouvrir ; ils doivent être conservés.
4. Essayer **1 100** : l’avertissement apparaît avant validation, l'enregistrement reste permis ; résultat 1 000 / 1 100 / −100 €. Revenir à 200.
5. Les affectations écrivent exclusivement des allocations, jamais de transaction ou virement bancaire. Ne pas saisir de données bancaires réelles. Aucun essai hors connexion demandé.

Contrôles automatisés : dans mobile, npm ci, npm test (dont tests/reservation.test.mjs avec le repository de production et SQLite fichier, fermé puis rouvert), npm run typecheck. La manipulation sur téléphone de Manu reste à valider avant le jalon suivant.
