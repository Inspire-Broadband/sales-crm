"use client";

import { useRouter } from "next/navigation";
import { filterControlClass } from "@/components/ui/field";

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
      className={filterControlClass}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
