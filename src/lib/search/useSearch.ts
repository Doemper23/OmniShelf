import { useEffect, useState } from 'react';
import { searchEverything, SearchOutcome } from './index';

const EMPTY: SearchOutcome = { results: [], failures: 0 };

/** Debounced, cancellable search. A new keystroke aborts the in-flight request. */
export function useSearch(query: string, delayMs = 450) {
  const [outcome, setOutcome] = useState<SearchOutcome>(EMPTY);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setOutcome(EMPTY);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(() => {
      searchEverything(trimmed, { signal: controller.signal })
        .then((o) => {
          if (!controller.signal.aborted) setOutcome(o);
        })
        .catch(() => {
          if (!controller.signal.aborted) setOutcome({ results: [], failures: 1 });
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, delayMs);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, delayMs]);

  return { ...outcome, loading };
}
