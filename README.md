# Dernier Convoi

Jouer à plusieurs appareils : le jeu est un simple dossier de fichiers, à déposer sur n'importe quel hébergement de pages en HTTPS. Toute partie a un code dès sa création : le bouton « Inviter » l'affiche avec un QR code, et d'autres appareils peuvent la rejoindre à tout moment. Seul, on joue même sans Internet. Les appareils se retrouvent par une base Firebase gratuite (Realtime Database, offre Spark) : son adresse est dans `config.js` et ses règles d'accès dans `firebase-regles.json`.

Sans Internet, sur le même Wi-Fi : `node server.js` sur un ordinateur (Node.js 18 ou plus). C'est alors lui qui arbitre. `PORT` change le port, `STORE` le fichier des parties sauvegardées.

- `cloud.js` : le partage de la partie entre appareils, coup par coup. Augmenter `VERSION` quand les règles du jeu ou les coups changent.
- `engine.js` : les règles, sans affichage. `bot.js` : l'adversaire ordinateur. `room.js` : une partie et ses écrans.
- `reach.js` : les cases accessibles et le chemin pour y aller. `cards.js` (cartes à retourner), `dice.js` (dés qui roulent), `board3d.js` : la route en 3D (three.js 0.147, licence MIT, fourni) ; ses couleurs sont dans `THEME` et ses véhicules dans `MODELS`. `style.css` : l'interface. `board.js` : vue du dessus de secours, sans WebGL. `app.js` : les vues et les commandes.
- `node scenarios.js` vérifie des situations précises, `node test.js 200` simule des parties entières.
- `qrcode.js` : qrcode-generator 1.4.4, Kazuhiko Arase, licence MIT.

Toute personne qui a le code d'une partie peut jouer pour n'importe quel joueur : c'est voulu, pour partager un seul téléphone.

`?v=…` dans `index.html` évite de mélanger anciens et nouveaux fichiers dans la mémoire du navigateur : augmenter ce nombre à chaque mise en ligne.
