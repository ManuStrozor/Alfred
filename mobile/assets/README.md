# Icônes Alfred

Source authentique : le favicon défini dans [la source historique](https://github.com/ManuStrozor/Alfred/blob/8490b4ace227f2c2f541309854e3405539543b5a/gas/Alfred.js) (`setFaviconUrl`), le fichier public Drive `logo-lowres.png`, 128 × 128 RGBA. Copie byte-for-byte : `alfred-original.png`, MD5 `6f67627ecb3e1d929f0f2bc58e798d17`, taille 17 293 octets. L'identité (bouclier et A dégradé turquoise–violet) n'est pas redessinée.

Les deux adaptations PNG 1024 × 1024 gardent le motif et les proportions de la source, avec redimensionnement Lanczos :
- `alfred-icon.png` : fond #0d0d1a (fond sombre historique), motif centré.
- `alfred-adaptive.png` : fond transparent, motif centré dans un rayon de 28,5 % du canevas pour la zone sûre Android (66 dp sur couche 108 dp). Fond défini dans app.json. Le masque du lanceur peut être circulaire, carré arrondi, etc.

Vérifié par Expo prebuild : ressources mipmap mdpi à xxxhdpi standard, rondes, premiers plans adaptatifs et XML adaptive-icon. Manifest : @mipmap/ic_launcher, @mipmap/ic_launcher_round, label @string/app_name. Vérifier également l'APK avec aapt et l'inventaire ZIP en CI.

Les variantes de l’icône du lanceur sont décrites dans [Interface](../../docs/interface.md).

## Icônes de l'interface et des notifications

- Connexion ChatGPT : tracé officiel du Blossom OpenAI, issu de l'archive SVG de la [charte OpenAI](https://openai.com/brand/) (`OAI_OpenAI-Blossom_Black.svg`). Seul le cadrage de la marge transparente et la couleur commune des icônes du menu sont adaptés ; le tracé et ses proportions sont conservés. Ce symbole identifie l'intégration ChatGPT, pas Alfred.
- Petites notifications Android : `native/reminders/drawable/alfred_reminder_icon.png` conserve à l'identique le canal alpha du logo historique `alfred-original.png`, en blanc monochrome transparent. Android applique la couleur système.
