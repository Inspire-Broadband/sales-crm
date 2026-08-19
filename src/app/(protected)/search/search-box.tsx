"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SearchIcon } from "@/components/ui/icons";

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
    <div className="relative">
      <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
      <input
        type="search"
        aria-label="Search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="নাম, মোবাইল নম্বর অথবা এলাকা লিখুন..."
        autoComplete="off"
        className="w-full rounded-lg border border-line bg-card py-2 pl-10 pr-3 text-sm text-ink placeholder:text-muted focus:border-signal"
      />
    </div>
  );
}
