# Spotifit Android 2.4.7

- L'application vérifie les mises à jour toute seule à chaque lancement : elle lit le fichier de version publié et compare avec la version installée.
- Une version plus récente s'annonce par une notification Android et par un bandeau « Mise à jour disponible » avec la version et le bouton Installer, sans navigateur.
- Le téléchargement est contrôlé (sha256 et clé de signature) avant l'ouverture de l'installateur système.
- Une installation qui échoue affiche maintenant le code réel du système (par exemple INSTALL_FAILED_UPDATE_INCOMPATIBLE) à l'écran et dans les journaux, au lieu de « Application non installée ».
- Le bouton « Rechercher des mises à jour » des réglages utilise la même vérification.

File: spotifit-android.apk
Size: 6928246 bytes
SHA-256: 5add01a2c669cbf456f71facc2ff7315483a14dd9953f864555fbcc8f52006b3
