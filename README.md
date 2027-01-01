# Contrecoup

**Le site : <https://octi-bg.github.io/Contrecoup/>** Entre ton pseudo Chess.com, c'est tout.

Ce qui suit explique comment faire tourner l'application sur ton propre ordinateur.

Analyse tes parties Chess.com avec Stockfish, directement sur ton ordinateur, et t'explique tes erreurs en français simple.
Pas de compte, pas de clé, rien de payant. Seul Chess.com est contacté, pour télécharger tes parties publiques.

## Premier lancement

1. Installe [Node.js](https://nodejs.org) (version LTS, 22.12 ou plus récente).
2. Ouvre un terminal dans ce dossier et installe les dépendances :
   ```
   npm install
   ```
3. Copie le fichier `.env.example` sous le nom `.env`, ouvre-le, et écris ton email après `CONTACT_EMAIL=`.
   Chess.com le demande pour pouvoir te contacter en cas de souci. Ce fichier reste sur ton ordinateur (il n'est jamais envoyé sur GitHub).
4. Lance l'application :
   ```
   npm start
   ```
5. Ouvre <http://localhost:3000> dans ton navigateur. Pour arrêter : `Ctrl+C` dans le terminal.

Les fois suivantes, `npm start` suffit.

## Utilisation

- **Coach** : une séance du jour (radar, puzzles, gaffes), un diagnostic tiré de tes parties, et 8 leçons courtes.
- **Puzzles** : des tactiques à ton niveau et par thème, le **radar** (repère tes pièces en danger dans tes propres positions), et tes gaffes à rejouer. Pour les gaffes, tout coup presque aussi bon que celui du moteur est accepté.
- **Parties** : clique sur « Analyser » (quelques secondes à une minute par partie), puis touche la partie pour la revoir. L'analyse continue si tu changes d'écran, mais garde l'onglet ouvert.
- **Review** : flèches ← → pour avancer, « Gaffe suivante » pour aller à l'essentiel, « Voir la suite » pour dérouler la variante du moteur (Échap pour revenir).
- **Stats** : se remplissent au fur et à mesure des analyses.

Les coups sont en notation française : R roi, D dame, T tour, F fou, C cavalier.

**Sur ton téléphone** (même Wi-Fi) : mets `HOST=0.0.0.0` dans `.env`, relance, puis ouvre `http://ADRESSE-IP-DE-TON-ORDI:3000`.

## Comment les coups sont classés

Chaque évaluation est convertie en chances de gain, du point de vue de celui qui vient de jouer.

| Catégorie | Chances de gain perdues |
|---|---|
| Meilleur coup | coup n°1 du moteur, ou échec et mat |
| Excellent | moins de 2 |
| Bon | 2 à 5 |
| Imprécision | 5 à 10 |
| Erreur | 10 à 20 |
| Gaffe | plus de 20 |
| Théorique | coup d'ouverture connu (sauf s'il perd 10 ou plus) |
| Occasion manquée | l'adversaire vient de faire une erreur, et ton coup lui rend l'avantage sans te laisser plus mal qu'avant |

Un mat forcé vaut 100 (ou 0 si tu le subis), un pat ou une nulle vaut 50. La précision sur 100 suit la méthode publiée par Lichess : elle ne sera pas identique à celle de Chess.com.

Les explications ne sont affichées que si elles sont vérifiées sur l'échiquier et dans la suite du moteur. Sinon, l'application montre seulement les variantes.

## Version en ligne (sans ordinateur)

`npm run online` prépare dans `online/` une version sans serveur : l'application, le moteur et toutes les parties déjà analysées.
`npm run online -- --recent` ne recalcule que le mois en cours (et le précédent en début de mois) : seuls `data/index.json` et les fichiers de mois produits sont alors à renvoyer.
Dans cette version, l'ajout de nouvelles parties passe par une nouvelle publication.

## Version publique (un site pour tout le monde)

`npm run site` prépare dans `site/` un site statique : chacun entre son pseudo, son navigateur lit ses parties publiques sur Chess.com et les analyse sur place. Aucun serveur, aucun compte.
La version en ligne est le contenu de ce dossier, sur la branche `gh-pages`.
Il suffit de déposer ce dossier chez un hébergeur de sites statiques (GitHub Pages, Netlify, Cloudflare Pages…). Les données restent dans le navigateur de chaque visiteur, avec les 400 parties les plus récentes environ.

## Pour les curieux

- `npm run dev` : mode développement. `npm test` : tests. `npm run typecheck` : vérification des types.
- `server/` : serveur local et cache. `shared/` : types, accès à Chess.com et nettoyage des parties. `src/lib/` : calculs, moteur, explications. `src/screens/` : écrans.
- Tes données sont dans `data/` (parties, évaluations, progression). Supprimer ce dossier remet tout à zéro.

Moteur : [Stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL-3.0). Positions d'ouverture tirées de [chess-eco-codes](https://github.com/kevinludwig/chess-eco-codes) (MIT, Kevin Ludwig). Puzzles : [base de Lichess](https://database.lichess.org/#puzzles) (CC0), sélection refaite avec `node scripts/build-puzzles.mjs`. Bruits de pièces : [« Chess Pieces Move (Close) » de JJTaynos](https://freesound.org/s/733927/) (CC0), découpés et filtrés ; les notes de réussite et d'erreur sont créées pour l'application.
