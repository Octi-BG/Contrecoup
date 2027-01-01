// Régénère src/data/openings.json à partir du fichier codes.json du paquet
// npm « chess-eco-codes » (licence MIT, © Kevin Ludwig).
// Usage : node scripts/build-openings.mjs chemin/vers/codes.json
import fs from 'node:fs';
import { Chess } from 'chess.js';

const codes = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const positions = new Set();
let skipped = 0;
for (const { moves } of Object.values(codes)) {
  const chess = new Chess();
  try {
    for (const san of moves.replace(/\d+\.+/g, ' ').trim().split(/\s+/)) {
      chess.move(san);
      positions.add(chess.fen().split(' ').slice(0, 3).join(' '));
    }
  } catch { skipped++; }
}
fs.writeFileSync('src/data/openings.json', JSON.stringify([...positions].sort()));
console.log(`${positions.size} positions, ${skipped} lignes ignorées`);
