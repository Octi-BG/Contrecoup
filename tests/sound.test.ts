import { beforeAll, describe, expect, it, vi } from 'vitest';

describe('bruitages', () => {
  let moveBetween: typeof import('../src/lib/sound.ts').moveBetween;
  beforeAll(async () => {
    vi.stubGlobal('localStorage', { getItem: () => null });
    vi.stubGlobal('window', { addEventListener: () => undefined });
    ({ moveBetween } = await import('../src/lib/sound.ts'));
  });
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  it('reconnaît le coup joué entre deux positions', () => {
    expect(moveBetween(start, 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')?.san).toBe('e4');
    expect(moveBetween('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', '4k3/8/8/3P4/8/8/8/4K3 b - - 0 1')?.isCapture()).toBe(true);
    expect(moveBetween('4k3/8/8/8/8/8/8/4K2R w K - 0 1', '4k3/8/8/8/8/8/8/5RK1 b - - 1 1')?.isKingsideCastle()).toBe(true);
  });
  it('se tait quand la position saute de plusieurs coups', () => {
    expect(moveBetween(start, start)).toBeNull();
    expect(moveBetween(start, 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2')).toBeNull();
  });
});
