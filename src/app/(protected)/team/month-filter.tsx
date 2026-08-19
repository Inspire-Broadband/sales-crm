"use client";

import { useRouter } from "next/navigation";
import { filterControlClass } from "@/components/ui/field";

/** `<input type="month">` filter, mirrors `StatusFilter`'s (`../leads/status-filter.tsx`) push-to-URL pattern. */
export function MonthFilter({ month }: { month: string }) {
  const router = useRouter();

  return (
    <label className="flex items-center gap-2 text-xs font-semibold text-ink-soft">
      মাস
      <input
        type="month"
        aria-label="Month filter"
        value={month}
        onChange={(event) => {
          const value = event.target.value;
          router.push(value ? `/team?month=${value}` : "/team");
        }}
        className={filterControlClass}
      />
    </label>
  );
}
