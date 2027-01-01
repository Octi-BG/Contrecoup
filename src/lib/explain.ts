/**
 * Explications en français simple. Règle d'or : chaque phrase est vérifiée sur
 * l'échiquier ET dans la suite du moteur. Sans certitude, on ne renvoie rien et
 * l'écran montre seulement la variante.
 */
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import type { PositionEval } from '../../shared/types.ts';
import { frenchSan, other, tryMove } from './chess.ts';

export type ReasonKind = 'mat' | 'mat-rate' | 'pat' | 'nulle' | 'prise' | 'fourchette' | 'clouage' | 'enfilade' | 'promotion' | 'occasion' | 'materiel';
export interface Reason { kind: ReasonKind; title: string; text: string }

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const NAME: Record<PieceSymbol, string> = { p: 'pion', n: 'cavalier', b: 'fou', r: 'tour', q: 'dame', k: 'roi' };
const fem = (p: PieceSymbol) => p === 'r' || p === 'q';
const ton = (p: PieceSymbol) => `${fem(p) ? 'ta' : 'ton'} ${NAME[p]}`;
const le = (p: PieceSymbol) => `${fem(p) ? 'la' : 'le'} ${NAME[p]}`;
const un = (p: PieceSymbol) => `${fem(p) ? 'une' : 'un'} ${NAME[p]}`;
const il = (p: PieceSymbol) => (fem(p) ? 'elle' : 'il');
const e = (p: PieceSymbol) => (fem(p) ? 'e' : '');
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Gain net (en points) si le camp au trait prend sur `sq` et que les échanges s'enchaînent. */
export function captureGain(chess: Chess, sq: Square): number {
  const target = chess.get(sq);
  const us = chess.turn();
  if (!target || target.color === us || target.type === 'k') return 0;
  const attackers = chess.attackers(sq, us)
    .map((from) => ({ from, type: chess.get(from)!.type }))
    .sort((a, b) => VALUE[a.type] - VALUE[b.type]);
  for (const { from, type } of attackers) {
    const promo = type === 'p' && (sq[1] === '8' || sq[1] === '1');
    const move = tryMove(chess, from + sq + (promo ? 'q' : ''));
    if (!move) continue; // pièce clouée ou roi qui se mettrait en échec
    const gain = VALUE[target.type] + (promo ? 8 : 0) - captureGain(chess, sq);
    chess.undo();
    return Math.max(0, gain);
  }
  return 0;
}

function material(chess: Chess, color: Color): number {
  let sum = 0;
  for (const p of chess.board().flat()) {
    if (p && p.type !== 'k') sum += p.color === color ? VALUE[p.type] : -VALUE[p.type];
  }
  return sum;
}

/** Position calme : pas d'échec, et aucune prise rentable à jouer tout de suite. */
function isQuiet(chess: Chess): boolean {
  if (chess.isCheck()) return false;
  return !chess.board().flat().some((p) => p && p.color !== chess.turn() && captureGain(chess, p.square) > 0);
}

interface Balance {
  gain: number;
  won: PieceSymbol[];
  lost: PieceSymbol[];
  /** La variante contient une promotion : les prises seules n'expliquent pas le bilan. */
  promoted: boolean;
}

/** Bilan des échanges pour `color`, arrêté sur une position calme, ou null si la variante n'en atteint aucune. */
function settle(fen: string, line: string[], color: Color): Balance | null {
  const chess = new Chess(fen);
  const start = material(chess, color);
  const stops: Balance[] = [];
  const won: PieceSymbol[] = [];
  const lost: PieceSymbol[] = [];
  let promoted = false;
  for (const uci of line.slice(0, 10)) {
    const m = tryMove(chess, uci);
    if (!m) break;
    if (m.captured) (m.color === color ? won : lost).push(m.captured);
    promoted ||= Boolean(m.promotion);
    if (chess.isGameOver() || isQuiet(chess)) {
      stops.push({ gain: material(chess, color) - start, won: [...won], lost: [...lost], promoted });
    }
  }
  const final = stops.at(-1);
  // Le plus tôt possible : inutile de citer des échanges neutres qui viennent bien après.
  return final ? stops.find((b) => b.gain === final.gain)! : null;
}

/** Pièce clouée sur son roi : si on l'enlève, le roi est attaqué par une nouvelle pièce. */
export function isPinned(chess: Chess, sq: Square): boolean {
  const piece = chess.get(sq);
  if (!piece || piece.type === 'k') return false;
  const king = chess.findPiece({ type: 'k', color: piece.color })[0];
  if (!king) return false;
  // Sur une copie : retirer une tour ou un roi effacerait les droits de roque.
  const copy = new Chess(chess.fen());
  copy.remove(sq);
  return copy.attackers(king, other(piece.color)).length > chess.attackers(king, other(piece.color)).length;
}

/** `mid` est-elle sur le segment droit entre `a` et `b` ? */
function isBetween(a: Square, mid: Square, b: Square): boolean {
  const d = (s: Square, t: Square) => [t.charCodeAt(0) - s.charCodeAt(0), t.charCodeAt(1) - s.charCodeAt(1)];
  const [x1, y1] = d(a, mid);
  const [x2, y2] = d(mid, b);
  return Math.sign(x1) === Math.sign(x2) && Math.sign(y1) === Math.sign(y2) && x1 * y2 === x2 * y1;
}

interface Tactic {
  kind: 'prise' | 'fourchette' | 'clouage' | 'enfilade' | 'promotion';
  move: Move;
  /** Pièce(s) visée(s). */
  victim: { type: PieceSymbol; square: Square };
  /** Enfilade : pièce placée devant la victime. */
  front?: { type: PieceSymbol; square: Square };
  forked?: { type: PieceSymbol; square: Square }[];
  undefended: boolean;
  pinned: boolean;
}

/** Reconnaît ce que gagne le camp au trait avec `line`. Ne regarde que ce que la variante confirme. */
export function findTactic(fen: string, line: string[]): Tactic | null {
  const chess = new Chess(fen);
  if (!line[0]) return null;
  const us = chess.turn();
  const target = line[0].slice(2, 4) as Square;
  const prey = chess.get(target);
  const undefended = prey ? chess.attackers(target, other(us)).length === 0 : false;
  const pinned = prey ? isPinned(chess, target) : false;
  const canWin = prey ? captureGain(chess, target) > 0 : false;

  // Pièces déjà clouées avant le coup, pour ne signaler que les nouveaux clouages.
  const enemy = chess.board().flat().filter((p) => p && p.color !== us && p.type !== 'k').map((p) => p!);
  const pinnedBefore = new Set(enemy.filter((p) => isPinned(chess, p.square)).map((p) => p.square));

  const move = tryMove(chess, line[0]);
  if (!move) return null;
  if (move.promotion) {
    return captureGain(chess, target) > 0 ? null
      : { kind: 'promotion', move, victim: { type: 'p', square: move.from }, undefended: false, pinned: false };
  }
  if (move.captured && canWin && prey && !move.isEnPassant()) {
    return { kind: 'prise', move, victim: { type: prey.type, square: target }, undefended, pinned };
  }

  // Fourchette ou clouage : le gain arrive au coup suivant de la même pièce (ou sur la pièce clouée).
  const afterMove = chess.fen();
  const reply = line[1] ? tryMove(chess, line[1]) : null;
  const follow = reply && line[2] ? tryMove(chess, line[2]) : null;
  if (!follow?.captured) return null;

  const board = new Chess(afterMove);
  const attacked = board.board().flat().flatMap((p) =>
    p && p.color !== us && p.type !== 'p' && board.attackers(p.square, us).includes(target) &&
    (p.type === 'k' || VALUE[p.type] > VALUE[move.piece] || board.attackers(p.square, other(us)).length === 0)
      ? [{ type: p.type, square: p.square }] : []);
  const hit = attacked.find((a) => a.square === follow.to);
  if (follow.from === target && attacked.length >= 2 && hit) {
    return { kind: 'fourchette', move, victim: hit, forked: attacked, undefended: false, pinned: false };
  }
  // Enfilade : la pièce de devant s'écarte, celle de derrière tombe.
  const front = board.get(reply!.from);
  const behind = board.get(follow.to);
  if (follow.from === target && front && behind && behind.type !== 'p' && 'brq'.includes(move.piece) &&
      reply!.from !== follow.to && board.attackers(reply!.from, us).includes(target) &&
      !board.attackers(follow.to, us).includes(target) && isBetween(target, reply!.from, follow.to)) {
    return {
      kind: 'enfilade', move, victim: { type: behind.type, square: follow.to },
      front: { type: front.type, square: reply!.from }, undefended: false, pinned: false,
    };
  }
  const nailed = board.get(follow.to);
  if (nailed && nailed.type !== 'p' && reply!.to !== follow.to && !pinnedBefore.has(follow.to) &&
      isPinned(board, follow.to) && 'brq'.includes(move.piece)) {
    return { kind: 'clouage', move, victim: { type: nailed.type, square: follow.to }, undefended: false, pinned: true };
  }
  return null;
}

const list = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} et ${items.at(-1)}`);

/** Décrit une tactique que TU peux jouer. */
function yourTactic(t: Tactic, verb: string): Reason {
  const san = frenchSan(t.move.san);
  const v = t.victim;
  switch (t.kind) {
    case 'prise':
      return {
        kind: 'occasion', title: `${cap(NAME[v.type])} à prendre`,
        text: `${verb} prendre ${le(v.type)} en ${v.square} avec ${ton(t.move.piece)} (${san})${t.undefended ? ` : ${il(v.type)} n'était pas défendu${e(v.type)}` : ' et gagner du matériel'}.`,
      };
    case 'fourchette':
      return {
        kind: 'fourchette', title: 'Fourchette possible',
        text: `${verb} jouer ${san} : ${ton(t.move.piece)} attaque en même temps ${list(t.forked!.map((f) => `${le(f.type)} en ${f.square}`))}. C'est une fourchette, l'adversaire ne peut pas tout sauver.`,
      };
    case 'clouage':
      return {
        kind: 'clouage', title: 'Clouage possible',
        text: `${verb} jouer ${san}, qui cloue ${le(v.type)} en ${v.square} : ${il(v.type)} ne peut plus quitter la ligne sans exposer son roi, et tu vas pouvoir ${v.type === 'q' || v.type === 'r' ? 'la' : 'le'} prendre.`,
      };
    case 'enfilade':
      return {
        kind: 'enfilade', title: 'Deux pièces alignées',
        text: `${verb} jouer ${san} : ${le(t.front!.type)} adverse est attaqué${e(t.front!.type)}, et quand ${il(t.front!.type)} s'écarte, tu prends ${le(v.type)} en ${v.square} juste derrière.`,
      };
    case 'promotion':
      return {
        kind: 'promotion', title: 'Promotion possible',
        text: `${verb} amener ton pion au bout et le transformer en ${NAME[t.move.promotion!]} (${san}).`,
      };
  }
}

/** Décrit ce que l'adversaire te fait après ton coup. */
function theirTactic(t: Tactic, fenBefore: string, played: Move): Reason {
  const san = frenchSan(t.move.san);
  const v = t.victim;
  if (t.kind === 'fourchette') {
    return {
      kind: 'fourchette', title: 'Tu permets une fourchette',
      text: `Après ${san}, ${le(t.move.piece)} adverse attaque en même temps ${list(t.forked!.map((f) => `${ton(f.type)} en ${f.square}`))}. C'est une fourchette : tu ne peux pas tout sauver.`,
    };
  }
  if (t.kind === 'clouage') {
    return {
      kind: 'clouage', title: 'Tu permets un clouage',
      text: `Après ${san}, ${ton(v.type)} en ${v.square} est cloué${e(v.type)} : ${il(v.type)} ne peut plus quitter la ligne sans exposer ton roi, et l'adversaire va ${fem(v.type) ? 'la' : 'le'} prendre.`,
    };
  }
  if (t.kind === 'enfilade') {
    return {
      kind: 'enfilade', title: 'Deux pièces alignées',
      text: `Après ${san}, ${ton(t.front!.type)} est attaqué${e(t.front!.type)}. Quand ${il(t.front!.type)} s'écarte, l'adversaire prend ${ton(v.type)} en ${v.square}, juste derrière sur la même ligne.`,
    };
  }
  if (t.kind === 'promotion') {
    return { kind: 'promotion', title: 'Un pion adverse passe', text: `Ton coup laisse un pion adverse aller au bout et devenir ${un(t.move.promotion!)} (${san}).` };
  }

  const title = `${cap(NAME[v.type])} en prise`;
  const by = `${le(t.move.piece)} adverse`;
  const why = t.undefended ? ` Rien ne ${fem(v.type) ? 'la' : 'le'} défend.`
    : VALUE[t.move.piece] < VALUE[v.type] ? ` ${cap(il(v.type))} vaut plus que ${le(t.move.piece)} qui ${fem(v.type) ? 'la' : 'le'} prend.` : '';
  if (v.square === played.to) {
    const start = played.captured
      ? `Tu prends ${un(played.captured)}, mais ${ton(v.type)} se fait reprendre en ${v.square} par ${by} (${san}).`
      : `Tu places ${ton(v.type)} en ${v.square}, où ${by} peut ${fem(v.type) ? 'la' : 'le'} prendre (${san}).`;
    return { kind: 'prise', title, text: start + why };
  }
  if (t.pinned) {
    return {
      kind: 'clouage', title: `${cap(NAME[v.type])} cloué${e(v.type)}`,
      text: `${cap(ton(v.type))} en ${v.square} est cloué${e(v.type)} devant ton roi, et ${by} peut ${fem(v.type) ? 'la' : 'le'} prendre (${san}).${why}`,
    };
  }
  const before = new Chess(fenBefore);
  const me = before.turn();
  const wasDefendedByMoved = before.attackers(v.square, me).includes(played.from);
  const after = new Chess(played.after);
  const stillDefended = after.attackers(v.square, me).includes(played.to);
  let threatened = false;
  try {
    before.setTurn(other(me));
    threatened = captureGain(before, v.square) > 0;
  } catch { /* roi en échec : on ne peut pas passer le tour, on n'affirme rien */ }
  const lead = threatened
    ? `${cap(ton(v.type))} en ${v.square} était déjà menacé${e(v.type)}, et ton coup ne ${fem(v.type) ? 'la' : 'le'} sauve pas : ${by} peut ${fem(v.type) ? 'la' : 'le'} prendre (${san}).`
    : wasDefendedByMoved && !stillDefended
      ? `${cap(ton(played.piece))} défendait ${ton(v.type)} en ${v.square}. En ${fem(played.piece) ? 'la' : 'le'} déplaçant, tu permets à l'adversaire de ${fem(v.type) ? 'la' : 'le'} prendre (${san}).`
      : `Après ton coup, ${by} peut prendre ${ton(v.type)} en ${v.square} (${san}).`;
  return { kind: 'prise', title, text: lead + why };
}

function count(pieces: PieceSymbol[]): string {
  return list((['q', 'r', 'b', 'n', 'p'] as const).flatMap((p) => {
    const n = pieces.filter((x) => x === p).length;
    return n === 0 ? [] : n === 1 ? [un(p)] : [`${['', '', 'deux', 'trois', 'quatre', 'cinq'][n] ?? n} ${NAME[p]}s`];
  }));
}

/** Bilan chiffré, quand aucun motif simple n'est reconnu mais que la suite du moteur gagne ou perd du matériel. */
function balanceReason(b: Balance, mine: boolean, lead: string): Reason | null {
  // Pour un simple pion d'écart, la vraie raison est souvent ailleurs : on se tait.
  if (b.promoted || Math.abs(b.gain) < 2) return null;
  const [main, back] = mine ? [b.won, b.lost] : [b.lost, b.won];
  if (!main.length) return null;
  const verb = mine ? 'tu gagnes' : 'tu perds';
  return {
    kind: 'materiel', title: mine ? 'Matériel à gagner' : 'Tu perds du matériel',
    text: `${lead} ${verb} ${count(main)}${back.length ? ` contre ${count(back)}` : ''} (déroule la suite ci-dessous pour voir comment).`,
  };
}

/** Précision sur le roi, uniquement si elle est visible sur l'échiquier au moment du mat. */
function kingDetail(mated: Chess): string {
  const loser = mated.turn();
  const king = mated.findPiece({ type: 'k', color: loser })[0];
  const file = king.charCodeAt(0);
  const rank = Number(king[1]);
  const forward = loser === 'w' ? 1 : -1;
  const home = loser === 'w' ? 1 : 8;
  if (rank !== home) return '';
  const front = [-1, 0, 1].map((d) => file + d).filter((f) => f >= 97 && f <= 104)
    .map((f) => mated.get(`${String.fromCharCode(f)}${rank + forward}` as Square));
  const checkers = mated.attackers(king, other(loser));
  const backRank = checkers.length === 1 && checkers[0][1] === king[1] && 'rq'.includes(mated.get(checkers[0])!.type);
  if (backRank && front.every((p) => p?.color === loser)) {
    return ' Ton roi est enfermé derrière ses propres pièces : pense à lui ouvrir une petite case de sortie.';
  }
  if (!front.some((p) => p?.color === loser && p.type === 'p')) return " Ton roi n'a aucun pion devant lui pour le protéger.";
  return '';
}

export interface ExplainInput {
  fenBefore: string;
  playedUci: string;
  before: PositionEval;
  after: PositionEval;
}

/** Raisons vérifiées d'une erreur que J'AI faite (la plus importante d'abord), ou liste vide. */
export function explainMyMistake({ fenBefore, playedUci, before, after }: ExplainInput, missedFirst = false): Reason[] {
  const chess = new Chess(fenBefore);
  const me = chess.turn();
  const played = tryMove(chess, playedUci);
  const best = before.lines[0];
  if (!played || !best) return [];
  const reply = after.lines[0];
  const problems: Reason[] = [];
  const missed: Reason[] = [];

  // --- Mats et nulles ---
  const hadMate = (best.score.mate ?? 0) > 0;
  const wasGettingMated = (best.score.mate ?? 0) < 0;
  const allowsMate = (reply?.score.mate ?? 0) > 0;
  const keepsMate = (reply?.score.mate ?? 0) < 0;
  if (hadMate && !keepsMate && after.terminal !== 'checkmate') {
    const n = best.score.mate!;
    const san = frenchSan(new Chess(fenBefore).move({ from: best.pv[0].slice(0, 2), to: best.pv[0].slice(2, 4), promotion: best.pv[0][4] }).san);
    missed.push({
      kind: 'mat-rate', title: 'Mat raté',
      text: n === 1 ? `Tu pouvais faire échec et mat tout de suite avec ${san}.`
        : `Tu avais un mat forcé en ${n} coups, en commençant par ${san}.`,
    });
  }
  if (after.terminal === 'stalemate') {
    problems.push({ kind: 'pat', title: 'Pat !', text: "Ton adversaire n'est pas en échec mais n'a plus aucun coup possible : c'est pat, donc partie nulle. Quand tu gagnes, vérifie toujours qu'il lui reste un coup." });
  } else if (after.terminal === 'draw') {
    problems.push({ kind: 'nulle', title: 'Partie nulle', text: 'Ce coup termine la partie sur une nulle, alors que ta position était meilleure que ça.' });
  }
  if (allowsMate && !wasGettingMated) {
    const n = reply.score.mate!;
    const board = new Chess(played.after);
    const sans: string[] = [];
    for (const uci of reply.pv) { const m = tryMove(board, uci); if (!m) break; sans.push(frenchSan(m.san)); }
    const detail = board.isCheckmate() ? kingDetail(board) : '';
    problems.push({
      kind: 'mat', title: n === 1 ? 'Tu te fais mater' : `Mat en ${n} contre toi`,
      text: (n === 1 ? `Ton coup permet un échec et mat immédiat : ${sans[0]}.`
        : `Après ton coup, l'adversaire a un mat forcé en ${n} coups, en commençant par ${sans[0]}.`) + detail,
    });
  }

  // --- Matériel : la suite du moteur doit confirmer une vraie différence d'au moins un pion ---
  if (!allowsMate && reply) {
    const ifPlayed = settle(fenBefore, [playedUci, ...reply.pv], me);
    const ifBest = settle(fenBefore, best.pv, me);
    const gap = ifPlayed && ifBest ? ifBest.gain - ifPlayed.gain : null;
    if (ifPlayed && ifPlayed.gain <= -1 && (hadMate || (gap !== null && gap >= 1))) {
      const theirs = findTactic(played.after, reply.pv);
      const reason = theirs ? theirTactic(theirs, fenBefore, played)
        : balanceReason(ifPlayed, false, 'Dans la suite prévue par le moteur,');
      if (reason) problems.push(reason);
    }
    // Si la suite du coup joué ne se calme jamais, le gain du meilleur coup reste vrai à lui seul.
    if (!hadMate && ifBest && ifBest.gain >= 1 && (gap === null || gap >= 1)) {
      const mine = findTactic(fenBefore, best.pv);
      // Même prise avec une autre pièce : « tu pouvais prendre » serait trompeur.
      const sameCapture = mine?.move.captured && mine.move.to === played.to;
      const san = frenchSan(tryMove(new Chess(fenBefore), best.pv[0])!.san);
      const reason = mine ? (sameCapture ? null : yourTactic(mine, 'Tu pouvais'))
        : balanceReason(ifBest, true, `Avec ${san}, dans la suite prévue par le moteur,`);
      if (reason) missed.push(reason);
    }
  }
  const all = missedFirst ? [...missed, ...problems] : [...problems, ...missed];
  // Un motif précis passe toujours avant le simple bilan des échanges.
  return [...all.filter((x) => x.kind !== 'materiel'), ...all.filter((x) => x.kind === 'materiel')];
}

/** Ce que l'erreur de l'ADVERSAIRE me permet, si c'est vérifié. */
export function explainOpponentMistake({ fenBefore, playedUci, before, after }: ExplainInput): Reason[] {
  const chess = new Chess(fenBefore);
  const me = other(chess.turn());
  const played = tryMove(chess, playedUci);
  const punish = after.lines[0];
  const best = before.lines[0];
  if (!played || !punish || !best) return [];
  if ((punish.score.mate ?? 0) > 0 && !((best.score.mate ?? 0) < 0)) {
    const san = frenchSan(tryMove(new Chess(played.after), punish.pv[0])?.san ?? '');
    const n = punish.score.mate!;
    return [{ kind: 'mat', title: 'Cadeau : un mat', text: n === 1 ? `Tu peux faire échec et mat avec ${san}.` : `Tu as maintenant un mat forcé en ${n} coups, en commençant par ${san}.` }];
  }
  const now = settle(fenBefore, [playedUci, ...punish.pv], me);
  const normal = settle(fenBefore, best.pv, me);
  if (!now || !normal || now.gain < 1 || now.gain - normal.gain < 1) return [];
  const t = findTactic(played.after, punish.pv);
  if (t) return [yourTactic(t, 'Tu peux')].map((r) => ({ ...r, text: r.text.replace("n'était pas", "n'est pas") }));
  const san = frenchSan(tryMove(new Chess(played.after), punish.pv[0])?.san ?? '');
  const reason = balanceReason(now, true, `Avec ${san}, dans la suite prévue par le moteur,`);
  return reason ? [reason] : [];
}
