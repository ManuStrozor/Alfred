# Icônes Alfred 0.5.2

Source authentique : le favicon défini dans `gas/Alfred.js` (`setFaviconUrl`), le fichier public Drive `logo-lowres.png`, 128 × 128 RGBA. Copie byte-for-byte : `alfred-original.png`, MD5 `6f67627ecb3e1d929f0f2bc58e798d17`, taille 17 293 octets. L'identité (bouclier et A dégradé turquoise–violet) n'est pas redessinée.

Les deux adaptations PNG 1024 × 1024 gardent le motif et les proportions de la source, avec redimensionnement Lanczos :
- `alfred-icon.png` : fond #0d0d1a (fond sombre GAS), motif centré.
- `alfred-adaptive.png` : fond transparent, motif centré dans un rayon de 28,5 % du canevas pour la zone sûre Android (66 dp sur couche 108 dp). Fond défini dans app.json. Le masque du lanceur peut être circulaire, carré arrondi, etc.

Vérifié par Expo prebuild : ressources mipmap mdpi à xxxhdpi standard, rondes, premiers plans adaptatifs et XML adaptive-icon. Manifest : @mipmap/ic_launcher, @mipmap/ic_launcher_round, label @string/app_name. Vérifier également l'APK avec aapt et l'inventaire ZIP en CI.

Menu : pilule en position absolue au-dessus du défilement, marge basse de 10 dp après zone système, fond translucide limité à la pilule, sans bande opaque de pleine largeur. Le contenu a une réserve basse égale à la hauteur mesurée de la pilule plus 34 dp afin que le dernier contrôle puisse défiler jusqu'au-dessus du menu. Menu masqué durant la saisie clavier, thème clair/sombre préservé. Aucun changement de données ou de service.
