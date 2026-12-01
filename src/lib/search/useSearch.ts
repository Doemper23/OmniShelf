import { useEffect, useState } from 'react';
import { track } from '@/lib/analytics';
import { useSettings } from '@/store/settings';
import { searchEverything, SearchOutcome } from './index';

const EMPTY: SearchOutcome = { results: [], failures: 0 };

/**
 * Debounced, cancellable search. A new keystroke aborts the in-flight request.
 * `loading` is derived (the latest settled query differs from the current one),
 * so the effect only sets state from async callbacks.
 */
export function useSearch(query: string, delayMs = 450) {
  const trimmed = query.trim();
  const active = trimmed.length >= 2;
  const [settled, setSettled] = useState<{ query: string; outcome: SearchOutcome }>({ query: '', outcome: EMPTY });

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      track('search');
      searchEverything(trimmed, { signal: controller.signal, lang: useSettings.getState().uiLanguage })
        .then((outcome) => !controller.signal.aborted && setSettled({ query: trimmed, outcome }))
        .catch(() => !controller.signal.aborted && setSettled({ query: trimmed, outcome: { results: [], failures: 1 } }));
    }, delayMs);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, active, delayMs]);

  if (!active) return { ...EMPTY, loading: false };
  const fresh = settled.query === trimmed;
  // Keep showing the previous results while the next ones load.
  return { ...settled.outcome, loading: !fresh };
}
