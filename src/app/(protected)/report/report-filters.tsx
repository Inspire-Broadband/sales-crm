"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { filterControlClass } from "@/components/ui/field";

export interface ReportFilterValues {
  sp: string; // "all" or a SalesPerson id
  source: string; // "all" or a LeadSource
  from: string; // "YYYY-MM-DD"
  to: string; // "YYYY-MM-DD"
}

/**
 * Report page filter bar: SalesPerson / Lead source selects, From/To date
 * inputs, Reset, and "সব সময়ের ডেটা" (all-time) quick button — Task 11 item
 * 10, mirroring the prototype's `renderReport` filter row
 * (`reference/inspire-broadband-crm.html`). Unlike `StatusFilter`/
 * `MonthFilter` (single-param pages), every control here must preserve the
 * *other* filters when it changes, so this reads the current query string
 * via `useSearchParams` and only overwrites the one field that changed.
 *
 * `salesPersonOptions` is `null` for a linked Sales Agent (scoped to
 * themselves) — the prototype hides the Sales person `<select>` entirely
 * for a scoped user and shows a fixed badge instead
 * (`${scope ? '<span class="badge">...' : '<select>...'}`); `scopedName`
 * carries that badge's label in that case.
 */
export function ReportFilters({
  values,
  salesPersonOptions,
  scopedName,
  sourceOptions,
  allTimeFrom,
  allTimeTo,
}: {
  values: ReportFilterValues;
  salesPersonOptions: { id: string; name: string }[] | null;
  scopedName: string | null;
  sourceOptions: { value: string; label: string }[];
  allTimeFrom: string;
  allTimeTo: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  function pushWith(overrides: Partial<ReportFilterValues>) {
    const params = new URLSearchParams(searchParams.toString());
    const next = { ...values, ...overrides };
    (Object.entries(next) as [keyof ReportFilterValues, string][]).forEach(([key, value]) => {
      if (!value || value === "all") {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    });
    router.push(`/report${params.toString() ? `?${params.toString()}` : ""}`);
  }

  return (
    <div className="flex flex-wrap items-end gap-3 rounded border border-line bg-card p-4">
      {salesPersonOptions ? (
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
          Sales person
          <select
            aria-label="Sales person filter"
            value={values.sp}
            onChange={(event) => pushWith({ sp: event.target.value })}
            className={filterControlClass}
          >
            <option value="all">সব Sales person</option>
            {salesPersonOptions.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <Badge tone="green" dot>
          {scopedName}
        </Badge>
      )}

      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
        Lead source
        <select
          aria-label="Lead source filter"
          value={values.source}
          onChange={(event) => pushWith({ source: event.target.value })}
          className={filterControlClass}
        >
          <option value="all">সব Lead source</option>
          {sourceOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
        From
        <input
          type="date"
          aria-label="From date"
          value={values.from}
          onChange={(event) => pushWith({ from: event.target.value })}
          className={filterControlClass}
        />
      </label>

      <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
        To
        <input
          type="date"
          aria-label="To date"
          value={values.to}
          onChange={(event) => pushWith({ to: event.target.value })}
          className={filterControlClass}
        />
      </label>

      <Button variant="secondary" size="sm" onClick={() => router.push("/report")}>
        Reset
      </Button>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => pushWith({ from: allTimeFrom, to: allTimeTo })}
      >
        সব সময়ের ডেটা
      </Button>
    </div>
  );
}
