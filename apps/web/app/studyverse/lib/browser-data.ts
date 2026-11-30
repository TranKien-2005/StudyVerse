"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

const updated = "studyverse:browser-data";
const emptySnapshot = () => null;

function snapshot(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function parse<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try { return JSON.parse(value) ?? fallback; } catch { return fallback; }
}

export function useBrowserData<T>(name: string, fallback: T) {
  const key = "studyverse:" + name;
  const subscribe = useCallback((change: () => void) => {
    const onStorage = (event: StorageEvent) => { if (event.key === key || event.key === null) change(); };
    const onUpdate = (event: Event) => { if ((event as CustomEvent<string>).detail === key) change(); };
    window.addEventListener("storage", onStorage);
    window.addEventListener(updated, onUpdate);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(updated, onUpdate);
    };
  }, [key]);
  const read = useCallback(() => snapshot(key), [key]);
  const raw = useSyncExternalStore(subscribe, read, emptySnapshot);
  const value = useMemo(() => parse(raw, fallback), [raw, fallback]);

  const save = useCallback((next: T | ((current: T) => T)) => {
    try {
      const latest = parse(snapshot(key), fallback);
      const value = typeof next === "function" ? (next as (current: T) => T)(latest) : next;
      localStorage.setItem(key, JSON.stringify(value));
      window.dispatchEvent(new CustomEvent(updated, { detail: key }));
      return true;
    } catch {
      return false;
    }
  }, [key, fallback]);
  return [value, save] as const;
}
