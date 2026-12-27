# Dernier Convoi

Jouer à plusieurs appareils : le jeu est un simple dossier de fichiers, à déposer sur n'importe quel hébergement de pages en HTTPS. Toute partie a un code dès sa création : le bouton « Inviter » l'affiche avec un QR code, et d'autres appareils peuvent la rejoindre à tout moment. Seul, on joue même sans Internet. Les appareils se retrouvent par une base Firebase gratuite (Realtime Database, offre Spark) : son adresse est dans `config.js` et ses règles d'accès dans `firebase-regles.json`.

Sans Internet, sur le même Wi-Fi : `node server.js` sur un ordinateur (Node.js 18 ou plus). C'est alors lui qui arbitre. `PORT` change le port, `STORE` le fichier des parties sauvegardées.

- `cloud.js` : le partage de la partie entre appareils, coup par coup. `migration.js` : le format des parties et le passage d'un format au suivant.
- `engine.js` : les règles, sans affichage. `bot.js` : l'adversaire ordinateur. `room.js` : une partie et ses écrans.
- `reach.js` : les cases accessibles et le chemin pour y aller. `cards.js` (cartes à retourner), `dice.js` (dés qui roulent), `board3d.js` : la route en 3D (three.js 0.147, licence MIT, fourni) ; ses couleurs sont dans `THEME` et ses véhicules dans `MODELS`. `style.css` : l'interface. `board.js` : vue du dessus de secours, sans WebGL. `app.js` : les vues et les commandes.
- `node scenarios.js` vérifie des situations précises, `node test.js 200` simule des parties entières.
- `qrcode.js` : qrcode-generator 1.4.4, Kazuhiko Arase, licence MIT.

Toute personne qui a le code d'une partie peut jouer pour n'importe quel joueur : c'est voulu, pour partager un seul téléphone.

## Appli installable

`manifest.webmanifest` et `icones/` permettent d'installer le jeu depuis le navigateur (Chrome : menu ⋮ → « Installer »), avec son icône et sans barre d'adresse. Il n'y a volontairement pas de service worker : l'appli charge toujours la version en ligne et se recharge comme une page ouverte. `icone-android-512.png` est rognée en rond ou en carré par le téléphone : garder le dessin dans le cercle central (80 % de la largeur).

## Mise en ligne

Chaque arrivée sur `main` déclenche `.github/workflows/en-ligne.yml` : tests, publication du site avec un nouveau `?v=…`, puis `mise-en-ligne.js`, qui installe les règles d'accès, amène les parties de la base au format actuel (`migration.js`), supprime celles d'un format trop ancien (`OLDEST`) et écrit le numéro de version dans la base. Les pages ouvertes le voient et se rechargent ; la partie reprend où elle en était.

Deux réglages du dépôt, à faire une fois :
1. Settings → Pages → Source : « GitHub Actions ».
2. Settings → Secrets and variables → Actions : un secret `FIREBASE_KEY`, qui contient le fichier JSON de la clé de compte de service (console Firebase → Paramètres du projet → Comptes de service → Générer une nouvelle clé privée). Cette clé ne doit jamais être mise dans le dépôt.

Tant qu'ils manquent, GitHub Pages publie `main` directement, sans conversion ni rechargement ; il faut alors augmenter `?v=…` à la main dans `index.html`.
