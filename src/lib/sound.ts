import { Chess, type Move } from 'chess.js';
import bad from '../assets/sounds/bad.wav';
import capture from '../assets/sounds/capture.wav';
import check from '../assets/sounds/check.wav';
import good from '../assets/sounds/good.wav';
import move1 from '../assets/sounds/move1.wav';
import move2 from '../assets/sounds/move2.wav';
import move3 from '../assets/sounds/move3.wav';
import win from '../assets/sounds/win.wav';

const FILES = { bad, capture, check, good, move1, move2, move3, win };
type Name = keyof typeof FILES;

let ctx: AudioContext | null = null;
const buffers = new Map<Name, AudioBuffer>();
let enabled = localStorage.getItem('sons') !== 'non';

async function load(audio: AudioContext) {
  await Promise.all((Object.keys(FILES) as Name[]).map(async (name) => {
    try {
      const data = await (await fetch(FILES[name])).arrayBuffer();
      buffers.set(name, await audio.decodeAudioData(data));
    } catch { /* ce son manquera, rien de grave */ }
  }));
}

/** Les navigateurs n'autorisent le son qu'après un geste, et iOS le coupe quand on quitte la page. */
function wake() {
  if (!enabled) return;
  if (!ctx) {
    ctx = new AudioContext();
    void load(ctx);
  }
  if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
}
for (const type of ['pointerdown', 'touchend', 'keydown']) window.addEventListener(type, wake, { capture: true, passive: true });

function play(name: Name, { delay = 0, rate = 1, gain = 1 } = {}) {
  const buffer = buffers.get(name);
  if (!enabled || !ctx || ctx.state !== 'running' || !buffer) return;
  const source = ctx.createBufferSource();
  const volume = ctx.createGain();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  volume.gain.value = gain;
  source.connect(volume).connect(ctx.destination);
  source.start(ctx.currentTime + delay);
}

/** Une pièce lourde sonne plus grave qu'un pion. */
const WEIGHT: Record<string, number> = { p: 1.14, n: 1.04, b: 1.06, r: 0.97, q: 0.92, k: 0.88 };
let turn = 0;
function tap(piece: string, delay = 0) {
  const rate = WEIGHT[piece] * (0.98 + Math.random() * 0.04);
  play((['move1', 'move2', 'move3'] as const)[turn++ % 3], { delay, rate });
}

export function playMove(m: Move) {
  if (m.isCapture() || m.isEnPassant()) play('capture', { rate: (WEIGHT[m.piece] + 1) / 2 });
  else tap(m.piece);
  if (m.isKingsideCastle() || m.isQueensideCastle()) tap('r', 0.13);
  if (m.san.endsWith('+') || m.san.endsWith('#')) play('check', { delay: 0.05 });
}

/** Le coup légal qui mène d'une position à l'autre, s'il existe. */
export function moveBetween(before: string, after: string): Move | null {
  const place = (fen: string) => fen.split(' ')[0];
  if (place(before) === place(after)) return null;
  return new Chess(before).moves({ verbose: true }).find((m) => place(m.after) === place(after)) ?? null;
}

// Un peu après le bruit de la pièce, pour qu'on entende bien les deux.
export const playGood = () => play('good', { delay: 0.16 });
export const playBad = () => play('bad', { delay: 0.05 });
export const playWin = () => play('win', { delay: 0.16 });
export const playTap = () => tap('p');

export const soundOn = () => enabled;
export function setSound(on: boolean) {
  enabled = on;
  localStorage.setItem('sons', on ? 'oui' : 'non');
  if (on) wake();
}
