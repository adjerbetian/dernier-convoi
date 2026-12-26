# Dernier Convoi

Jouer à plusieurs appareils : le jeu est un simple dossier de fichiers, à déposer sur n'importe quel hébergement de pages en HTTPS. Toute partie a un code dès sa création : le bouton « Inviter » l'affiche avec un QR code, et d'autres appareils peuvent la rejoindre à tout moment. Seul, on joue même sans Internet. Un appareil est le maître, tous gardent la partie entière, et un autre prend le relais si le maître disparaît. Le service public et gratuit de PeerJS met les appareils en relation, puis ils se parlent directement.

Sans Internet, sur le même Wi-Fi : `node server.js` sur un ordinateur (Node.js 18 ou plus). C'est alors lui qui arbitre. `PORT` change le port, `STORE` le fichier des parties sauvegardées.

- `mesh.js` : le maître, les suiveurs et le relais. Augmenter `VERSION` quand les règles ou les messages changent.
- `engine.js` : les règles, sans affichage. `bot.js` : l'adversaire ordinateur. `room.js` : une partie et ses écrans.
- `dice.js` (dés qui roulent), `board3d.js` : la route en 3D (three.js 0.147, licence MIT, fourni) ; ses couleurs sont dans `THEME` et ses véhicules dans `MODELS`. `style.css` : l'interface. `board.js` : vue du dessus de secours, sans WebGL. `app.js` : les vues et les commandes.
- `node scenarios.js` vérifie des situations précises, `node test.js 200` simule des parties entières.
- `peerjs.min.js` : PeerJS 1.5.5, licence MIT.
- `qrcode.js` : qrcode-generator 1.4.4, Kazuhiko Arase, licence MIT.

Toute personne qui a le code d'une partie peut jouer pour n'importe quel joueur : c'est voulu, pour partager un seul téléphone.

`?v=…` dans `index.html` évite de mélanger anciens et nouveaux fichiers dans la mémoire du navigateur : augmenter ce nombre à chaque mise en ligne.
