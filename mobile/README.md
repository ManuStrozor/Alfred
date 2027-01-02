# Alfred Android

Application Expo SDK 54 / React Native 0.81 / React 19 / TypeScript 5.9. Le point d’entrée réel est `jalon2.js`, qui enregistre `JalonDeux.tsx` ; l’identité Android `fr.manu.alfred.banque` et la base SQLite locale sont stables.

- `src/domain/` : calculs métier purs ;
- `src/data/` : services, persistance SQLite et clients de lecture bancaire / partage ;
- `src/design/` : composants et parcours d’interface ;
- `native/` et `plugins/` : intégrations Android (gestes, widget, icône, rappels, chiffrement et transport) ;
- `tests/` : assertions et scénarios synthétiques ; aucune donnée réelle.

## Vérification locale

Depuis ce dossier, avec Node 24 (minimum déclaré dans package.json) :
```sh
npm ci
npm run typecheck
npm test
```

Le workflow Android couvre en plus les contrats des services, les vérifications JVM, Expo prebuild et Gradle. [Architecture](../docs/architecture.md) · [Moteur et stockage](../docs/donnees.md) · [Interface](../docs/interface.md) · [Procédure de livraison](../docs/livraison.md) · [APK actuelle](../docs/etat-actuel.md).

Les anciennes fiches de jalons et d’interface sont archivées dans [Git](../docs/historique.md), pas dans les instructions de développement actives. Aucun déploiement ni signature à partir d’un simple lancement local.
