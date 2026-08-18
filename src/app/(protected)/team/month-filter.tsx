"use client";

import { useRouter } from "next/navigation";

/** `<input type="month">` filter, mirrors `StatusFilter`'s (`../leads/status-filter.tsx`) push-to-URL pattern. */
export function MonthFilter({ month }: { month: string }) {
  const router = useRouter();

  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      মাস
      <input
        type="month"
        aria-label="Month filter"
        value={month}
        onChange={(event) => {
          const value = event.target.value;
          router.push(value ? `/team?month=${value}` : "/team");
        }}
        className="rounded border border-line bg-paper px-3 py-1.5 text-sm text-ink outline-none focus:border-signal"
      />
    </label>
  );
}
