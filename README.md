# Troupeau

Jeu d'ambiance en équipes : un thème est lu, chacun réfléchit en silence, puis tout le monde répond **en même temps** après « 1, 2, 3 ». Même réponse : l'équipe marque. Sinon : raté.

- 652 cartes (200 Agneau, 175 Brebis, 115 Bélier, 62 Dilemmes, 42 Chiffres, 58 Éclairs)
- 4 à 12 joueurs en équipes, ou mode Trio à 3
- Un seul téléphone, aucun compte, aucun serveur, fonctionne hors ligne une fois installé

## Ce qui change par rapport au jeu de cartes classique

| Mécanique | Effet sur la partie |
|---|---|
| **Mise choisie** (1, 2, 3 pts ou Éclair) | L'équipe décide de son risque, au lieu de subir la carte piochée |
| **Cagnotte encaisser / tenter** | Tension à chaque réussite, retournements de score |
| **Événements du loup** (8 types, environ 1 tirage sur 5) | Casse la routine : mime, chrono, lettre imposée, vol de points, manche collective |
| **Chrono de réflexion** (10, 15 ou 25 s) | Rythme constant, pas de tours qui s'éternisent |
| **Pioche sans répétition** mémorisée | On ne revoit pas une carte avant d'avoir épuisé le paquet |
| **Statistiques de fin** | Séries, synchros, ratés : matière à revanche |

## Publier sur GitHub Pages

1. Créer un dépôt (par exemple `troupeau`) et y déposer tout le contenu de ce dossier à la racine.
2. Settings > Pages > Source : `Deploy from a branch`, branche `main`, dossier `/ (root)`.
3. Le jeu est en ligne à `https://<pseudo>.github.io/troupeau/`. Sur téléphone : Partager > Sur l'écran d'accueil pour l'installer comme une appli.

## Ajouter ou modifier des cartes

Tout est dans `js/cards.js`, une ligne par carte. Les dilemmes s'écrivent `["Option A","Option B"]`, les Éclairs sont des listes de 4 thèmes.
Après une mise à jour, incrémenter `CACHE` dans `sw.js` (`troupeau-v2`, etc.) pour forcer le rafraîchissement hors ligne.

## Structure

```
index.html            page unique
css/style.css         direction artistique
js/cards.js           base de cartes
js/app.js             moteur de jeu
sw.js                 mode hors ligne
manifest.webmanifest  installation sur écran d'accueil
icon.svg              icône
```
