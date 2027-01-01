// Régénère src/data/puzzles.json à partir de la base de puzzles Lichess (domaine public, CC0) :
// https://database.lichess.org/lichess_db_puzzle.csv.zst (un début de fichier suffit)
// Usage : node scripts/build-puzzles.mjs chemin/vers/lichess_db_puzzle.csv.zst
import fs from 'node:fs';
import zlib from 'node:zlib';
import { Chess } from 'chess.js';

const THEMES = ['mateIn1', 'mateIn2', 'backRankMate', 'hangingPiece', 'fork', 'pin', 'skewer', 'discoveredAttack', 'defensiveMove'];
const PER_BAND = 16; // par thème et par tranche de 100 points
const buckets = new Map();

/** Le fichier est une suite de blocs zstd, chacun précédé d'un en-tête de 12 octets qui donne sa taille. */
function* readLines(file) {
  const data = fs.readFileSync(file);
  let rest = '';
  for (let at = 0; at + 12 <= data.length;) {
    if ((data.readUInt32LE(at) & 0xfffffff0) >>> 0 !== 0x184d2a50) throw new Error('Format inattendu');
    const size = data.readUInt32LE(at + 8);
    if (at + 12 + size > data.length) return; // dernier bloc coupé
    const parts = (rest + zlib.zstdDecompressSync(data.subarray(at + 12, at + 12 + size)).toString()).split('\n');
    rest = parts.pop();
    yield* parts;
    at += 12 + size;
  }
}
let total = 0;
for (const line of readLines(process.argv[2])) {
    const [id, fen, moves, rating, deviation, popularity, plays, themeText] = line.split(',');
    const r = Number(rating);
    if (!(r >= 400 && r < 1300) || Number(popularity) < 88 || Number(plays) < 800 || Number(deviation) > 95) continue;
    const list = moves.split(' ');
    if (list.length > 6) continue; // 3 coups à trouver au maximum
    const themes = themeText.split(' ');
    const theme = THEMES.find((t) => themes.includes(t));
    if (!theme) continue;
    const key = `${theme}:${Math.floor(r / 100)}`;
    const bucket = buckets.get(key) ?? [];
    if (bucket.length >= PER_BAND) continue;
    const chess = new Chess(fen);
    for (const m of list) chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
    bucket.push([id, fen, moves, r, theme, themes.includes('middlegame') ? 1 : 0]);
    buckets.set(key, bucket);
    total++;
}
const all = [...buckets.values()].flat().sort((a, b) => a[3] - b[3]);
fs.writeFileSync('src/data/puzzles.json', JSON.stringify(all));
console.log(total, Object.fromEntries(THEMES.map((t) => [t, all.filter((p) => p[4] === t).length])), 'milieu', all.filter((p) => p[5]).length);
