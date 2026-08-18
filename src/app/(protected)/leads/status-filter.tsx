"use client";

import { useRouter } from "next/navigation";

export function StatusFilter({
  status,
  options,
}: {
  status: string;
  options: { value: string; label: string }[];
}) {
  const router = useRouter();

  return (
    <select
      aria-label="Status filter"
      value={status}
      onChange={(event) => {
        const value = event.target.value;
        router.push(value === "all" ? "/leads" : `/leads?status=${value}`);
      }}
      className="rounded border border-line bg-paper px-3 py-1.5 text-sm text-ink outline-none focus:border-signal"
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
