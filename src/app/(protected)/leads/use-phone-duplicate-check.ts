"use client";

import { useEffect, useState } from "react";
import { PHONE_REGEX } from "@/lib/validation/lead";

export interface PhoneDuplicateCheck {
  /** A request is in flight (debounce elapsed, waiting on the API). */
  checking: boolean;
  /** A confirmed duplicate was found — submit should be blocked. */
  duplicate: boolean;
  /** Bengali warning copy to show next to the phone field, or `null`. */
  message: string | null;
}

const DEBOUNCE_MS = 400;

interface CheckPhoneResponse {
  duplicate: boolean;
  name?: string;
  salesPerson?: string;
  entryDate?: string;
}

interface CheckState {
  checking: boolean;
  /** Which (trimmed) phone this result was computed for. */
  phone: string;
  duplicate: boolean;
  message: string | null;
}

const IDLE_STATE: CheckState = { checking: false, phone: "", duplicate: false, message: null };

/**
 * Debounced client-side counterpart of the prototype's
 * `checkPhoneDuplicate()` (`reference/inspire-broadband-crm.html`), backed
 * by `GET /api/leads/check-phone`. Re-runs on every `phone` change (matches
 * the prototype's "warns as you type" behavior), skipping the request
 * entirely until `phone` is a syntactically complete 11-digit number so it
 * doesn't spam the API while the user is still typing.
 *
 * `excludeId` is the lead currently being edited (if any), so a lead never
 * flags itself as a duplicate of itself.
 *
 * Internally keeps track of *which* phone number a result was computed for
 * and only surfaces it when that still matches the current `phone` — this
 * lets the effect's body do nothing but `return` (no synchronous `setState`
 * call) when the phone is invalid/still-typing, with every actual
 * `setState` call happening inside the debounce timer / fetch callbacks
 * instead (see `react-hooks/set-state-in-effect`).
 */
export function usePhoneDuplicateCheck(phone: string, excludeId?: string): PhoneDuplicateCheck {
  const trimmed = phone.trim();
  const isValidPhone = PHONE_REGEX.test(trimmed);

  const [state, setState] = useState<CheckState>(IDLE_STATE);

  useEffect(() => {
    if (!isValidPhone) return;

    let cancelled = false;
    const timer = setTimeout(() => {
      setState((prev) => ({ ...prev, checking: true, phone: trimmed }));

      const params = new URLSearchParams({ phone: trimmed });
      if (excludeId) params.set("excludeId", excludeId);

      fetch(`/api/leads/check-phone?${params.toString()}`)
        .then((res) => (res.ok ? (res.json() as Promise<CheckPhoneResponse>) : null))
        .then((data) => {
          if (cancelled) return;
          if (data?.duplicate) {
            setState({
              checking: false,
              phone: trimmed,
              duplicate: true,
              message: `এই লিড আগে থেকেই যোগ করা হয়েছে — "${data.name}", সেলস পারসন: ${
                data.salesPerson || "অনির্ধারিত"
              }, তারিখ: ${data.entryDate || "—"}`,
            });
          } else {
            setState({ checking: false, phone: trimmed, duplicate: false, message: null });
          }
        })
        .catch(() => {
          // Network hiccup on a background duplicate check shouldn't block
          // the user from typing/submitting — the server re-validates the
          // unique phone constraint on save regardless.
          if (!cancelled)
            setState({ checking: false, phone: trimmed, duplicate: false, message: null });
        });
    }, DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmed, isValidPhone, excludeId]);

  // Only trust `state` when it was computed for the exact phone currently
  // shown — otherwise (invalid, or changed since the last check started)
  // report idle rather than stale data from a previous phone number.
  if (!isValidPhone || state.phone !== trimmed) {
    return { checking: isValidPhone, duplicate: false, message: null };
  }
  return { checking: state.checking, duplicate: state.duplicate, message: state.message };
}
