import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import type { PositionEval, Score } from '../shared/types.ts';
import { captureGain, explainMyMistake, isPinned } from '../src/lib/explain.ts';

const ev = (score: Score, ...pv: string[]): PositionEval => ({ lines: [{ score, pv }] });

describe('gain d’une prise', () => {
  it('pièce non défendue, défendue, et prise perdante', () => {
    expect(captureGain(new Chess('4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1'), 'd5')).toBe(3);
    expect(captureGain(new Chess('4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1'), 'd5')).toBe(0);
    expect(captureGain(new Chess('4k3/8/4p3/3q4/8/8/8/3RK3 w - - 0 1'), 'd5')).toBe(4);
  });
  it('un attaquant cloué ne compte pas', () => {
    // La tour e2 est clouée par la tour e8 : elle ne peut pas prendre en a2.
    expect(captureGain(new Chess('k3r3/8/8/8/8/8/n3R3/4K3 w - - 0 1'), 'a2')).toBe(0);
  });
  it('repère un clouage sans toucher aux droits de roque', () => {
    const c = new Chess('4k3/8/8/8/1b6/2N5/8/R3K2R w KQ - 0 1');
    expect(isPinned(c, 'c3')).toBe(true);
    expect(isPinned(c, 'h1')).toBe(false);
    expect(c.fen()).toContain('KQ');
  });
});

describe('explications', () => {
  it('dame posée sur une case attaquée', () => {
    const r = explainMyMistake({
      fenBefore: '4k3/8/4p3/8/8/8/3Q4/4K3 w - - 0 1', playedUci: 'd2d5',
      before: ev({ cp: 800 }, 'd2d4', 'e8e7'), after: ev({ cp: 100 }, 'e6d5', 'e1e2'),
    });
    expect(r[0].kind).toBe('prise');
    expect(r[0].text).toContain('Tu places ta dame en d5');
    expect(r[0].text).toContain('exd5');
  });

  it('même chose côté Noirs', () => {
    const r = explainMyMistake({
      fenBefore: '4k3/3q4/8/8/8/4P3/8/4K3 b - - 0 1', playedUci: 'd7d4',
      before: ev({ cp: 800 }, 'd7d5', 'e1e2'), after: ev({ cp: 100 }, 'e3d4', 'e8e7'),
    });
    expect(r[0].text).toContain('Tu places ta dame en d4');
  });

  it('mat du sot : mat immédiat permis par les Blancs', () => {
    const c = new Chess();
    for (const m of ['f3', 'e5']) c.move(m);
    const r = explainMyMistake({
      fenBefore: c.fen(), playedUci: 'g2g4', before: ev({ cp: -80 }, 'e2e4'), after: ev({ mate: 1 }, 'd8h4'),
    });
    expect(r[0]).toMatchObject({ kind: 'mat' });
    expect(r[0].text).toContain('Dh4#');
  });

  it('mat raté par les Noirs', () => {
    const c = new Chess();
    for (const m of ['f3', 'e5', 'g4']) c.move(m);
    const r = explainMyMistake({
      fenBefore: c.fen(), playedUci: 'a7a6', before: ev({ mate: 1 }, 'd8h4'), after: ev({ cp: -50 }, 'e2e4', 'd7d5'),
    });
    expect(r[0]).toMatchObject({ kind: 'mat-rate' });
    expect(r[0].text).toContain('Dh4#');
  });

  it('pat alors que je gagnais', () => {
    const r = explainMyMistake({
      fenBefore: '7k/8/8/6Q1/8/8/8/K7 w - - 0 1', playedUci: 'g5g6',
      before: ev({ mate: 5 }, 'a1b2'), after: { lines: [], terminal: 'stalemate' },
    });
    expect(r.map((x) => x.kind)).toContain('pat');
  });

  it('fourchette de cavalier confirmée par la variante', () => {
    // Après a3, Cc2+ attaque le roi e1 et la tour a1.
    const r = explainMyMistake({
      fenBefore: 'r3k3/8/8/8/1n6/8/P7/R3K3 w - - 0 1', playedUci: 'a2a3',
      before: ev({ cp: 100 }, 'e1d2', 'e8e7'), after: ev({ cp: 500 }, 'b4c2', 'e1d2', 'c2a1', 'd2c3'),
    });
    expect(r[0].kind).toBe('fourchette');
    expect(r[0].text).toContain('ton roi en e1');
    expect(r[0].text).toContain('ta tour en a1');
  });

  it('enfilade : le roi s’écarte, la dame tombe', () => {
    const r = explainMyMistake({
      fenBefore: '4rk2/ppp5/8/6Q1/1PP1r1K1/8/P5PP/1N6 w - - 13 32', playedUci: 'g4f5',
      before: ev({ cp: 500 }, 'g4h3', 'f8f7', 'b1d2', 'e8h8', 'h3g3', 'e4e6'),
      after: ev({ cp: 400 }, 'e8e5', 'f5f6', 'e5g5', 'f6g5', 'e4c4', 'g2g4'),
    });
    expect(r[0].kind).toBe('enfilade');
    expect(r[0].text).toContain('ta dame en g5');
  });

  it('ne dit rien quand la raison n’est pas certaine', () => {
    const start = new Chess().fen();
    expect(explainMyMistake({
      fenBefore: start, playedUci: 'a2a3', before: ev({ cp: 300 }, 'e2e4', 'e7e5'), after: ev({ cp: 100 }, 'e7e5', 'e2e4'),
    })).toEqual([]);
  });

  it('ne parle pas de matériel perdu si je le récupère aussitôt', () => {
    // Échange de tours : rien n'est vraiment perdu.
    expect(explainMyMistake({
      fenBefore: '3r2k1/8/8/8/8/8/3R4/3RK3 w - - 0 1', playedUci: 'd2d5',
      before: ev({ cp: 500 }, 'd2d8'), after: ev({ cp: -400 }, 'd8d5', 'd1d5', 'g8f7'),
    }).filter((x) => x.kind === 'prise' && x.text.includes('ta tour'))).toEqual([]);
  });
});
