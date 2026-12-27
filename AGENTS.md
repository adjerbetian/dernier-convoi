# Consignes pour les agents qui travaillent sur Dernier Convoi

Jeu de course et de baston au tour par tour, dans le navigateur. Lire `README.md` d'abord. Textes et commentaires en français.

## Travailler à plusieurs
- Partir de la dernière version de `main`, sur une branche à soi, et ouvrir de petites pull requests, une idée à la fois, avec des captures.
- Ne jamais pousser sur `main` sans l'accord d'Alexandre : tout ce qui y arrive est mis en ligne aussitôt, y compris pour les parties en cours.
- Interface et graphismes, à modifier librement : `style.css`, `index.html`, `board3d.js` (`THEME`, `MODELS`), `board.js`, `cards.js`, `dice.js`, `aide.js` (textes d'explication). `app.js` : par petites touches, plusieurs agents y travaillent.
- Règles, données et partage entre appareils, à ne pas changer pour une raison graphique : `engine.js`, `reach.js`, `bot.js`, `room.js`, `cloud.js`, `migration.js`, `config.js`, `server.js`, `firebase-regles.json`, `.github/`.

## Contraintes
- JavaScript, HTML et CSS simples, sans framework, compilation ni dépendance.
- Garder les `id`, les attributs `data-act` et `data-pick` et les noms exportés.
- Un nouveau fichier va dans `index.html` et dans la liste `FILES` de `server.js`.
- Le dépôt est public : aucun secret, aucune donnée personnelle, seulement des images et polices libres de droits.
- Une partie est rejouée depuis la liste de ses coups. Changer les règles, l'ordre des tirages au sort ou les demandes faites aux joueurs change donc les parties en cours : augmenter `FORMAT` dans `migration.js` et y écrire dans `STEPS` le passage depuis l'ancien format. Sinon, augmenter aussi `OLDEST` : la mise en ligne supprime alors les parties plus anciennes, ce qui demande l'accord d'Alexandre.

## Style
« Poussière et boulons » : BD, ambiance Mad Max, orange et sableux, contours épais. Dangers : triangles rouges. Véhicules : S, M, L (codes internes `L`, `M`, `P` : léger, moyen, poids lourd ; `B` moto ; `T`, `U`, `C` tracteur, tourelle et citerne du Mastodonte).

## Extensions
`MODS` (extensions) et `TEAMS` (équipes) dans `engine.js` ; une partie les choisit avec `cfg.mods` et `cfg.kinds`. Une extension ajoutée ne doit rien changer aux parties qui ne la prennent pas.

## Vérifier
- `node server.js`, puis http://localhost:3000 : la base en ligne n'est pas utilisée.
- Téléphone en hauteur (390x844), couché (844x390) et télé (1920x1080, vue « Plateau »), à 2 et à 4 joueurs.
- `node scenarios.js`, `node test.js 200`, `node migration.test.js`, `node essai.js captures`. GitHub les relance sur chaque pull request, avec les captures en pièce jointe.
- Tout élément du jeu s'explique au toucher : lui donner `data-help="sorte:nom"` et son texte dans `aide.js`.
