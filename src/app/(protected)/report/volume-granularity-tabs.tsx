"use client";

import { useRouter, useSearchParams } from "next/navigation";
import type { VolumeGranularity } from "@/lib/reporting/reports";

const TABS: { value: VolumeGranularity; label: string }[] = [
  { value: "day", label: "দৈনিক" },
  { value: "month", label: "মাসিক" },
  { value: "year", label: "বাৎসরিক" },
];

/** Day/Month/Year tabs for the "Lead volume by SalesPerson x time-period" panel — preserves every other Report filter. */
export function VolumeGranularityTabs({ current }: { current: VolumeGranularity }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  return (
    <div className="mb-3 flex gap-2">
      {TABS.map((tab) => (
        <button
          key={tab.value}
          type="button"
          onClick={() => {
            const params = new URLSearchParams(searchParams.toString());
            params.set("gran", tab.value);
            router.push(`/report?${params.toString()}`);
          }}
          aria-pressed={current === tab.value}
          className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
            current === tab.value
              ? "border-ink bg-ink text-white"
              : "border-line bg-card text-ink-soft hover:bg-paper"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
