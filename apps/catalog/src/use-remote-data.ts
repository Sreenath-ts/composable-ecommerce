import { useEffect, useState } from 'react';

export type RemoteData<T> =
  { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; value: T };

// Runs a loader once per key and ignores answers that arrive after the key changed.
export function useRemoteData<T>(
  key: string,
  load: () => Promise<T>,
): {
  state: RemoteData<T>;
  retry: () => void;
} {
  const [state, setState] = useState<RemoteData<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    load().then(
      (value) => {
        if (!cancelled) {
          setState({ status: 'ready', value });
        }
      },
      (caught: unknown) => {
        if (!cancelled) {
          setState({
            status: 'error',
            message: caught instanceof Error ? caught.message : 'Could not load this data',
          });
        }
      },
    );
    return () => {
      cancelled = true;
    };
    // The loader is re-created on every render; the key is the real dependency.
  }, [key, attempt]);

  return { state, retry: () => setAttempt((count) => count + 1) };
}
