/** Mentions de la version publique : données, sources et licences. */
export function About() {
  return (
    <details className="about">
      <summary>Tes données, sources et licences</summary>
      <p>Seul ton pseudo est envoyé, à Chess.com, pour lire tes parties publiques. Les analyses et ta progression restent dans ce navigateur : les effacer, ou changer d'appareil, repart de zéro.</p>
      <p>Projet indépendant, sans lien avec Chess.com. Analyse par <a href="https://github.com/nmrugg/stockfish.js">Stockfish.js</a> (GPL-3.0). Puzzles : <a href="https://database.lichess.org/#puzzles">Lichess</a> (CC0). Ouvertures : <a href="https://github.com/kevinludwig/chess-eco-codes">chess-eco-codes</a> (MIT). Bruits de pièces : <a href="https://freesound.org/s/733927/">JJTaynos</a> (CC0).</p>
    </details>
  );
}
