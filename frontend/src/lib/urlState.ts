import { useCallback, useEffect, useState } from 'react';

const URL_CHANGE_EVENT = 'pantera:url-change';

export function notifyUrlChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(URL_CHANGE_EVENT));
  }
}

function readParam(key: string): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const val = params.get(key);
  return val && val.trim() !== '' ? val : null;
}

export function setUrlParam(
  key: string,
  value: string | number | null,
  options: { replace?: boolean } = {}
): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (value === null || value === '') {
    url.searchParams.delete(key);
  } else {
    url.searchParams.set(key, String(value));
  }
  const next = `${url.pathname}${url.search}${url.hash}`;
  if (`${window.location.pathname}${window.location.search}${window.location.hash}` === next) {
    return;
  }
  if (options.replace) {
    window.history.replaceState(null, '', next);
  } else {
    window.history.pushState(null, '', next);
  }
  notifyUrlChange();
}

export function clearUrlParams(keys: string[], options: { replace?: boolean } = {}): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  let changed = false;
  keys.forEach((key) => {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      changed = true;
    }
  });
  if (!changed) return;
  const next = `${url.pathname}${url.search}${url.hash}`;
  if (options.replace) {
    window.history.replaceState(null, '', next);
  } else {
    window.history.pushState(null, '', next);
  }
  notifyUrlChange();
}

export function useUrlParam(key: string): [string | null, (val: string | null) => void] {
  const [value, setValue] = useState<string | null>(() => readParam(key));

  useEffect(() => {
    const sync = () => setValue(readParam(key));
    window.addEventListener('popstate', sync);
    window.addEventListener(URL_CHANGE_EVENT, sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener(URL_CHANGE_EVENT, sync);
    };
  }, [key]);

  const update = useCallback(
    (next: string | null) => {
      setValue(next && next.trim() !== '' ? next : null);
      setUrlParam(key, next);
    },
    [key]
  );

  return [value, update];
}

export function useUrlId(key: string): [number | null, (id: number | null) => void] {
  const [raw, setRaw] = useUrlParam(key);
  const parsed = raw ? Number(raw) : NaN;
  const id = Number.isInteger(parsed) && parsed > 0 ? parsed : null;

  const setId = useCallback(
    (nextId: number | null) => {
      setRaw(nextId !== null && nextId > 0 ? String(nextId) : null);
    },
    [setRaw]
  );

  return [id, setId];
}
