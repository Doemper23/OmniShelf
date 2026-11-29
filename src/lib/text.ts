/** Lowercase, strip diacritics/punctuation, collapse whitespace, drop leading article. */
export function normalizeTitle(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(the|a|an) /, '');
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[b.length];
}

/**
 * 0..1 similarity between a query and a candidate title.
 * Combines whole-string edit distance with a prefix bonus, so that
 * "east of edn" ~ "East of Eden" and "dune" ~ "Dune: Part Two" both score well.
 */
export function titleSimilarity(query: string, title: string): number {
  const q = normalizeTitle(query);
  const t = normalizeTitle(title);
  if (!q || !t) return 0;
  if (q === t) return 1;

  const editRatio = 1 - levenshtein(q, t) / Math.max(q.length, t.length);

  // Candidate starts with the query (user typed the beginning of a longer title).
  const prefix = t.startsWith(q) ? 0.75 + 0.2 * (q.length / t.length) : 0;

  // Compare against the candidate cut to the query length (typo in a prefix).
  const head = t.slice(0, q.length);
  const headRatio = q.length >= 4 ? (1 - levenshtein(q, head) / q.length) * 0.8 : 0;

  // Token overlap, tolerant of word order.
  const qt = new Set(q.split(' '));
  const tt = new Set(t.split(' '));
  let shared = 0;
  qt.forEach((w) => tt.has(w) && shared++);
  const tokenRatio = (2 * shared) / (qt.size + tt.size);

  return Math.max(editRatio, prefix, headRatio, tokenRatio * 0.9);
}
