"use client";

import { useSearchParams } from "next/navigation";

export function useFilterParam<T extends string>(key: string, options: readonly T[], fallback: T) {
  const params = useSearchParams();
  const value = options.find((option) => option === params.get(key)) ?? fallback;

  function select(next: T) {
    if (next === value || !options.includes(next)) return;
    const url = new URL(window.location.href);
    if (next === fallback) url.searchParams.delete(key);
    else url.searchParams.set(key, next);
    window.history.pushState(null, "", url);
  }
  return [value, select] as const;
}
