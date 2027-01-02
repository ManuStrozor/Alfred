# Signature Android Alfred

Cette branche ne contient que le circuit de signature protégé. Le code de l’application et ses tests vivent sur [`main`](https://github.com/ManuStrozor/Alfred/tree/main).

- Le workflow ne démarre que si `signing/release-request.json` change sur `alfred-signing`. Chaque demande nécessite l’accord distinct de Manu et son approbation dans l’environnement GitHub `alfred-release-signing` (sans contournement administrateur).
- Le workflow vérifie la provenance et le SHA-256 de l’APK non signée, l’identité Android et son certificat. Il publie ensuite seulement l’APK signée et son empreinte. Le job de publication n’accède pas à la clé ; le job de signature ne publie pas.
- Préserver le secret existant `ALFRED_ANDROID_SIGNING_JSON` et l’identité Android. GitHub ne permet pas de relire la valeur du secret depuis ses réglages ; la perte de la clé compromet les mises à jour des APK déjà installées. Ne jamais déposer ni publier la clé ou son mot de passe.
- `python3 -B signing/sign_test.py` exécute la suite de tests sur données fictives, sans accès à la clé réelle.

L’amorçage de l’identité de signature est terminé. Les anciennes recettes et scripts restent [archivés dans Git](https://github.com/ManuStrozor/Alfred/tree/fe3cdef935eb45866b7648610dac1492155c8ccc/signing) ; ne pas relancer l’amorçage. Voir [qualité et livraison](https://github.com/ManuStrozor/Alfred/blob/main/docs/livraison.md).
