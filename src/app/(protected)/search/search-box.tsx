"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const DEBOUNCE_MS = 300;

/**
 * Debounced search input, pushes `?q=...` into the URL so the server
 * component (`page.tsx`) re-runs `searchScoped` — same push-to-URL
 * shape as `StatusFilter`/`MonthFilter` (`../leads/status-filter.tsx`,
 * `../team/month-filter.tsx`), debounced (like
 * `usePhoneDuplicateCheck`, `../leads/use-phone-duplicate-check.ts`)
 * since this fires on every keystroke rather than a single `onChange`.
 */
export function SearchBox({ initialQuery }: { initialQuery: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initialQuery);

  useEffect(() => {
    const trimmed = value.trim();
    if (trimmed === initialQuery.trim()) return;

    const timer = setTimeout(() => {
      router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
    }, DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [value, initialQuery, router]);

  return (
    <input
      type="text"
      aria-label="Search"
      value={value}
      onChange={(event) => setValue(event.target.value)}
      placeholder="নাম, মোবাইল নম্বর অথবা এলাকা লিখুন..."
      autoComplete="off"
      className="w-full rounded border border-line bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-signal"
    />
  );
}
