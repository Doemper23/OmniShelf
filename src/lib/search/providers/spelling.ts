import { fetchJson, q } from '../http';

/**
 * Uses Wikipedia's search "did you mean" suggestion as a general-purpose
 * title spell-checker ("est of edn" -> "east of eden").
 */
export async function spellingSuggestion(query: string, signal?: AbortSignal): Promise<string | undefined> {
  const data = await fetchJson<{ query?: { searchinfo?: { suggestion?: string } } }>(
    `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${q(query)}&srinfo=suggestion&srprop=&srlimit=1&format=json&origin=*`,
    { signal, timeoutMs: 4000 },
  );
  const s = data.query?.searchinfo?.suggestion;
  return s && s.toLowerCase() !== query.toLowerCase() ? s : undefined;
}
