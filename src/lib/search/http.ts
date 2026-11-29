import { Platform } from 'react-native';

/** Identifies the app to APIs that ask for it (MusicBrainz requires a descriptive User-Agent). */
export const USER_AGENT = 'OmniShelf/0.1.0 (mobile watchlist app)';

export async function fetchJson<T>(
  url: string,
  opts: { timeoutMs?: number; init?: RequestInit; signal?: AbortSignal } = {},
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 7000);
  const onOuterAbort = () => controller.abort();
  opts.signal?.addEventListener('abort', onOuterAbort);
  try {
    const headers: Record<string, string> = { Accept: 'application/json', ...(opts.init?.headers as Record<string, string>) };
    // Browsers forbid setting User-Agent; native platforms allow it.
    if (Platform.OS !== 'web') headers['User-Agent'] = USER_AGENT;
    const res = await fetch(url, { ...opts.init, headers, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onOuterAbort);
  }
}

export function yearOf(date?: string | number | null): number | undefined {
  if (date == null) return undefined;
  const y = parseInt(String(date).slice(0, 4), 10);
  return Number.isFinite(y) && y > 0 ? y : undefined;
}

export const q = encodeURIComponent;
