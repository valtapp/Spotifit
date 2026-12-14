# Clé de signature Android de Spotifit

Cette clé signe toutes les versions Android de Spotifit. Elle reste dans ce
dépôt privé. Ne la supprime jamais.

## Identifiants

- Fichier : `upload-keystore.jks`
- Alias : `spotifit`
- Mot de passe du magasin et de la clé : `JlrvC3VJVUEzF5QkYEMUfAFI`
- Type : JKS, RSA 2048 bits, validité 10000 jours
- Valide du 14 décembre 2026 au 1er mai 2054
- Titulaire : `CN=Spotifit, OU=Android, O=Spotifit, L=Paris, C=FR`

## Empreinte SHA-256 du certificat

```
74:EA:0D:3F:A6:01:A9:13:37:5B:50:8E:08:8A:1A:7C:4B:A4:2F:52:D2:58:1D:D2:46:1F:D9:A8:DD:1E:00:C2
```

## Règle

Ne jamais supprimer cette clé. Toute nouvelle version d'Android doit être
signée avec elle. Si elle est perdue, les téléphones refusent les mises à
jour : il faut alors désinstaller l'application et perdre les données locales.

## Changement de clé

Les versions 2.4.4 et plus anciennes étaient signées avec une autre clé debug
(empreinte `72:20:2F:8A:16:69:1A:2B:37:7F:E2:05:A0:65:21:D7:60:83:CE:7F:11:25:54:5D:BF:80:57:69:00:D4:18:1B`).
Cette clé n'existe plus. La 2.4.5 est la première version signée avec la clé
de ce dossier. Une désinstallation de la 2.4.4 est donc nécessaire une seule
fois.

## Utilisation

Le fichier `signing.gradle` applique la clé aux constructions Android. Le
mot de passe peut aussi venir de la variable d'environnement
`SPOTIFIT_KEYSTORE_PASSWORD`.
