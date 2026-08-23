/**
 * Pure, DB-free and ExcelJS-free mapping/validation logic for
 * scripts/seed-from-excel.ts.
 *
 * Kept separate so the string->enum lookup tables and row-validation
 * helpers can be unit-tested (see seed-from-excel-mappings.test.ts)
 * without needing a live database or an actual .xlsx file.
 */
import {
  ConnectionStatus,
  ConnectionType,
  LeadStatus,
} from "../src/generated/prisma/enums";

/**
 * Explicit string -> canonical Lead Source display-text lookup table.
 *
 * Keys are lowercased/trimmed exact strings as they appear in the
 * "Lead Source" column of the sample-data spreadsheet; values are the
 * canonical display text the app stores directly on `Lead.source` (no
 * longer a fixed enum — see `@/lib/leads/constants.ts`'s doc comment; the
 * canonical values here match `prisma/seed.ts`'s `DEFAULT_LEAD_SOURCES`,
 * which is what a fresh database's `LeadSource` reference list starts
 * with). This is an explicit table (not a `.toUpperCase().replace()`
 * transform) so every mapping is reviewable and unknown inputs fail closed
 * (the row is skipped, see `scripts/seed-from-excel.ts`) instead of
 * silently creating a new, inconsistently-spelled source.
 */
export const LEAD_SOURCE_MAP: Record<string, string> = {
  facebook: "Facebook",
  referral: "Referral",
  "walk-in": "Walk-in",
  "walk in": "Walk-in",
  "phone call": "Phone Call",
  website: "Website",
  visit: "Visit",
  "sales booth": "Sales Booth",
  other: "Other",
};

/** Explicit string -> LeadStatus lookup table (see LEAD_SOURCE_MAP doc). */
export const LEAD_STATUS_MAP: Record<string, LeadStatus> = {
  new: LeadStatus.NEW,
  contacted: LeadStatus.CONTACTED,
  interested: LeadStatus.INTERESTED,
  negotiation: LeadStatus.NEGOTIATION,
  won: LeadStatus.WON,
  lost: LeadStatus.LOST,
};

/** Explicit string -> ConnectionType lookup table (see LEAD_SOURCE_MAP doc). */
export const CONNECTION_TYPE_MAP: Record<string, ConnectionType> = {
  home: ConnectionType.HOME,
  corporate: ConnectionType.CORPORATE,
};

/** Explicit string -> ConnectionStatus lookup table (see LEAD_SOURCE_MAP doc). */
export const CONNECTION_STATUS_MAP: Record<string, ConnectionStatus> = {
  active: ConnectionStatus.ACTIVE,
  inactive: ConnectionStatus.INACTIVE,
  suspended: ConnectionStatus.SUSPENDED,
};

function normalize(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed.toLowerCase() : undefined;
}

/** Maps a raw "Lead Source" cell value to a canonical display-text source, or undefined if unrecognized. */
export function mapLeadSource(raw: unknown): string | undefined {
  const key = normalize(raw);
  return key === undefined ? undefined : LEAD_SOURCE_MAP[key];
}

/** Maps a raw "Status" cell value to a LeadStatus, or undefined if unrecognized. */
export function mapLeadStatus(raw: unknown): LeadStatus | undefined {
  const key = normalize(raw);
  return key === undefined ? undefined : LEAD_STATUS_MAP[key];
}

/** Maps a raw "Connection Type" cell value to a ConnectionType, or undefined if unrecognized. */
export function mapConnectionType(raw: unknown): ConnectionType | undefined {
  const key = normalize(raw);
  return key === undefined ? undefined : CONNECTION_TYPE_MAP[key];
}

/** Maps a raw "Connection Status" cell value to a ConnectionStatus, or undefined if unrecognized. */
export function mapConnectionStatus(
  raw: unknown,
): ConnectionStatus | undefined {
  const key = normalize(raw);
  return key === undefined ? undefined : CONNECTION_STATUS_MAP[key];
}

/**
 * Bangladeshi mobile numbers are 11 digits starting "01" then an operator
 * digit 3-9 then 8 more digits. The shipped sample-data workbook masks the
 * last 8 digits with literal "X" characters for privacy (e.g.
 * "017XXXXXXXX"), so this validator accepts digits OR the "X" mask in
 * that position, but still rejects garbage (wrong length, wrong prefix,
 * letters other than the mask).
 */
const PHONE_REGEX = /^01[3-9][0-9Xx]{8}$/;

export function isValidPhone(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  return PHONE_REGEX.test(raw.trim());
}

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parses a strict "YYYY-MM-DD" date-only string (as ExcelJS returns for
 * text-formatted date cells in the sample workbook) into a UTC Date.
 * Returns undefined for anything that isn't a valid date-only string.
 */
export function parseDateOnly(raw: unknown): Date | undefined {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw;
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!DATE_ONLY_REGEX.test(trimmed)) return undefined;
  const date = new Date(`${trimmed}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/**
 * Parses a Taka amount cell. Blank/null/undefined is treated as 0 (many
 * rows legitimately have no probable-sale/bill amount). A present but
 * non-numeric value returns undefined so the caller can treat it as a
 * row error.
 */
export function parseMoneyTk(raw: unknown): number | undefined {
  if (raw === null || raw === undefined || raw === "") return 0;
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return undefined;
  return Math.round(n);
}

/**
 * Parses a *required* Taka amount cell (e.g. a sales target). Unlike
 * parseMoneyTk, a blank value is invalid, not 0.
 */
export function parseRequiredMoneyTk(raw: unknown): number | undefined {
  if (raw === null || raw === undefined || raw === "") return undefined;
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return undefined;
  return Math.round(n);
}

/** Trims a required text cell; returns undefined if missing/blank. */
export function requiredText(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/** Trims an optional text cell to a string, or undefined if missing/blank. */
export function optionalText(raw: unknown): string | undefined {
  return requiredText(raw);
}
