import { beforeEach, describe, expect, it, vi } from 'vitest';

const proxyCover = vi.fn();
vi.mock('@/lib/search/providers/proxy', () => ({ proxyCover: (...a: unknown[]) => proxyCover(...a) }));

describe('cover lookup', () => {
  beforeEach(() => {
    proxyCover.mockReset();
    vi.resetModules();
  });

  it('asks the service once for concurrent identical requests and remembers the answer', async () => {
    proxyCover.mockResolvedValue('https://img/cover.jpg');
    const { resolveCover, peekCover } = await import('@/lib/covers');
    const spec = { category: 'album' as const, title: 'Kind of Blue', creator: 'Miles Davis' };
    const [a, b] = await Promise.all([resolveCover(spec), resolveCover(spec)]);
    expect([a, b]).toEqual(['https://img/cover.jpg', 'https://img/cover.jpg']);
    await resolveCover(spec);
    expect(proxyCover).toHaveBeenCalledTimes(1);
    expect(peekCover(spec)).toBe('https://img/cover.jpg');
  });

  it('does not remember failures, so a later attempt can succeed', async () => {
    proxyCover.mockRejectedValueOnce(new Error('502')).mockResolvedValueOnce('https://img/ok.jpg');
    const { resolveCover } = await import('@/lib/covers');
    const spec = { category: 'game' as const, title: 'Hades', year: 2020 };
    expect(await resolveCover(spec)).toBeUndefined();
    expect(await resolveCover(spec)).toBe('https://img/ok.jpg');
  });

  it('skips categories the service does not cover and very short titles', async () => {
    const { resolveCover } = await import('@/lib/covers');
    expect(await resolveCover({ category: 'book', title: 'Dune' })).toBeUndefined();
    expect(await resolveCover({ category: 'movie', title: 'X' })).toBeUndefined();
    expect(proxyCover).not.toHaveBeenCalled();
  });

  it('limits how many lookups run at the same time', async () => {
    let active = 0;
    let peak = 0;
    proxyCover.mockImplementation(async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      return 'u';
    });
    const { resolveCover } = await import('@/lib/covers');
    await Promise.all(Array.from({ length: 20 }, (_, i) => resolveCover({ category: 'movie', title: `Film ${i}` })));
    expect(peak).toBeLessThanOrEqual(4);
    expect(proxyCover).toHaveBeenCalledTimes(20);
  });
});
