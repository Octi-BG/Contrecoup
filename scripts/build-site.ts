/** Version publique : un site statique dans site/, où chacun entre son pseudo. À déposer chez n'importe quel hébergeur. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const version = new Date().toISOString();
execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--mode', 'web'], { stdio: 'inherit', env: { ...process.env, SITE_VERSION: version } });
// Lu par l'application pour se mettre à jour toute seule.
fs.writeFileSync('site/version.json', JSON.stringify({ version }));
fs.mkdirSync('site/engine', { recursive: true });
for (const ext of ['js', 'wasm']) fs.copyFileSync(`node_modules/stockfish/bin/stockfish-19-lite-single.${ext}`, `site/engine/stockfish.${ext}`);
// Le moteur est sous licence GPL : son texte l'accompagne.
const license = fs.readdirSync('node_modules/stockfish').find((f) => /^(copying|licen)/i.test(f));
if (!license) throw new Error('Licence de Stockfish introuvable');
fs.copyFileSync(`node_modules/stockfish/${license}`, 'site/engine/LICENCE.txt');
fs.writeFileSync('site/.nojekyll', '');
