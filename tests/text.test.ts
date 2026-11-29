import { describe, expect, it } from 'vitest';
import { levenshtein, normalizeTitle, titleSimilarity } from '@/lib/text';

describe('normalizeTitle', () => {
  it('strips diacritics, punctuation and leading articles', () => {
    expect(normalizeTitle('Édentől keletre')).toBe('edentol keletre');
    expect(normalizeTitle('The Lord of the Rings: The Two Towers')).toBe('lord of the rings the two towers');
    expect(normalizeTitle('Rock & Roll')).toBe('rock and roll');
  });
});

describe('titleSimilarity', () => {
  it('tolerates small typos', () => {
    expect(levenshtein('east of edn', 'east of eden')).toBe(1);
    expect(titleSimilarity('East of Edn', 'East of Eden')).toBeGreaterThan(0.85);
    expect(titleSimilarity('abey road', 'Abbey Road')).toBeGreaterThan(0.85);
  });
  it('scores prefixes of longer titles well', () => {
    expect(titleSimilarity('dune', 'Dune: Part Two')).toBeGreaterThan(0.75);
  });
  it('keeps unrelated titles low', () => {
    expect(titleSimilarity('East of Eden', 'Breaking Bad')).toBeLessThan(0.4);
  });
});
