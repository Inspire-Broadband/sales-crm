"use client";

import { useActionState, useState } from "react";
import type { ConnectionType, LeadStatus } from "@/generated/prisma/enums";
import {
  CONNECTION_TYPE_LABELS,
  CONNECTION_TYPE_ORDER,
  LEAD_STATUS_LABELS,
  LEAD_STATUS_ORDER,
  SALES_BOOTH_SOURCE_NAME,
} from "@/lib/leads/constants";
import { toDateInputValue, todayAsDateInputValue } from "@/lib/format";
import { INITIAL_LEAD_FORM_STATE, type LeadFormState } from "./lead-form-state";
import { usePhoneDuplicateCheck } from "./use-phone-duplicate-check";
import { Button } from "@/components/ui/button";
import { fieldErrorClass, inputClass, labelClass } from "@/components/ui/field";
import { Callout } from "@/components/ui/layout";

export interface LeadFormValues {
  id: string;
  name: string;
  phone: string;
  area: string | null;
  package: string | null;
  source: string;
  boothLocation: string | null;
  connectionType: ConnectionType;
  salesPersonId: string | null;
  status: LeadStatus;
  followUpDate: Date | null;
  entryDate: Date;
  value: number;
  notes: string | null;
}

interface LeadFormProps {
  lead?: LeadFormValues;
  salesPeople: { id: string; name: string }[];
  /** `Area.name` rows (`@/lib/admin/areas/queries`), for the `area` field's `<datalist>` suggestions. */
  areas?: string[];
  /** `BoothLocation.name` rows, for the `boothLocation` field's `<datalist>` suggestions. */
  boothLocations?: string[];
  /** `LeadSource.name` rows, for the `source` `<select>`'s options — admin-editable, see `@/lib/leads/constants.ts`. */
  leadSources?: string[];
  /** `Package.name` rows, for the `package` field's `<datalist>` suggestions. */
  packages?: string[];
  action: (state: LeadFormState, formData: FormData) => Promise<LeadFormState>;
  submitLabel: string;
}

/**
 * Task 13: the input/label styling now comes from the shared design system
 * (`@/components/ui/field`) instead of a per-form copy of the same class
 * string — four forms had drifted into four near-identical definitions.
 * `fieldClass` stays local: it's just this form's row spacing.
 */
const fieldClass = "flex flex-col gap-1.5";

export function LeadForm({
  lead,
  salesPeople,
  areas = [],
  boothLocations = [],
  leadSources = [],
  packages = [],
  action,
  submitLabel,
}: LeadFormProps) {
  const [state, formAction, isPending] = useActionState(action, INITIAL_LEAD_FORM_STATE);
  const [phone, setPhone] = useState(lead?.phone ?? "");
  const [source, setSource] = useState<string>(lead?.source ?? leadSources[0] ?? "");

  const phoneDuplicate = usePhoneDuplicateCheck(phone, lead?.id);
  const showBooth = source === SALES_BOOTH_SOURCE_NAME;
  const blockSubmit = phoneDuplicate.duplicate || isPending;
  // An existing lead's saved source might no longer be in the current
  // admin-managed list (renamed/deleted since) — matches the product
  // decision that renames/deletes don't retroactively touch existing
  // leads. Without this, the <select> below would silently fall back to
  // whichever option happens to render first, changing the lead's source
  // the moment the form is saved even if this field was never touched.
  const sourceOptions =
    lead && lead.source && !leadSources.includes(lead.source)
      ? [lead.source, ...leadSources]
      : leadSources;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className={fieldClass}>
        <label className={labelClass} htmlFor="entryDate">
          Added date
        </label>
        <input
          id="entryDate"
          name="entryDate"
          type="date"
          defaultValue={lead ? toDateInputValue(lead.entryDate) : todayAsDateInputValue()}
          required
          className={inputClass}
        />
        {state.fieldErrors.entryDate ? (
          <p className={fieldErrorClass}>{state.fieldErrors.entryDate}</p>
        ) : null}
      </div>

      <div className={fieldClass}>
        <label className={labelClass} htmlFor="name">
          Customer name
        </label>
        <input
          id="name"
          name="name"
          defaultValue={lead?.name ?? ""}
          placeholder="যেমন: Rahim Uddin"
          required
          className={inputClass}
        />
        {state.fieldErrors.name ? (
          <p className={fieldErrorClass}>{state.fieldErrors.name}</p>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className={fieldClass}>
          <label className={labelClass} htmlFor="phone">
            Phone
          </label>
          <input
            id="phone"
            name="phone"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="017XXXXXXXX"
            maxLength={11}
            inputMode="numeric"
            required
            className={inputClass}
          />
          {state.fieldErrors.phone ? (
            <p className={fieldErrorClass}>{state.fieldErrors.phone}</p>
          ) : null}
        </div>
        <div className={fieldClass}>
          <label className={labelClass} htmlFor="area">
            Area
          </label>
          <input
            id="area"
            name="area"
            defaultValue={lead?.area ?? ""}
            placeholder="যেমন: Mirpur"
            list="area-list"
            autoComplete="off"
            className={inputClass}
          />
          {/*
            Suggestions only — a `<datalist>` never restricts what the
            `<input>` above can hold, so this stays hand-typed free text
            (not a `<select>`), matching the "Area/Booth are typed, not
            forced" rule and the prototype's own free-text `f-area` field.
          */}
          <datalist id="area-list">
            {areas.map((area) => (
              <option key={area} value={area} />
            ))}
          </datalist>
        </div>
      </div>

      {phoneDuplicate.message ? (
        <Callout tone="warning" role="status" className="-mt-2 text-xs font-semibold">
          {phoneDuplicate.message}
        </Callout>
      ) : null}

      <div className="grid grid-cols-2 gap-4">
        <div className={fieldClass}>
          <label className={labelClass} htmlFor="package">
            Package
          </label>
          <input
            id="package"
            name="package"
            defaultValue={lead?.package ?? ""}
            placeholder="যেমন: 20 Mbps"
            list="package-list"
            autoComplete="off"
            className={inputClass}
          />
          {/* Suggestions only, same as area/boothLocation — package was always free text. */}
          <datalist id="package-list">
            {packages.map((pkg) => (
              <option key={pkg} value={pkg} />
            ))}
          </datalist>
        </div>
        <div className={fieldClass}>
          <label className={labelClass} htmlFor="source">
            Lead source
          </label>
          <select
            id="source"
            name="source"
            value={source}
            onChange={(event) => setSource(event.target.value)}
            className={inputClass}
          >
            {sourceOptions.length === 0 ? <option value="">— কোনো source নেই —</option> : null}
            {sourceOptions.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          {state.fieldErrors.source ? (
            <p className={fieldErrorClass}>{state.fieldErrors.source}</p>
          ) : null}
        </div>
      </div>

      {showBooth ? (
        <div className={fieldClass}>
          <label className={labelClass} htmlFor="boothLocation">
            Sales Booth Location
          </label>
          <input
            id="boothLocation"
            name="boothLocation"
            defaultValue={lead?.boothLocation ?? ""}
            placeholder="যেমন: Mirpur 10 Booth"
            list="booth-location-list"
            autoComplete="off"
            className={inputClass}
          />
          <datalist id="booth-location-list">
            {boothLocations.map((booth) => (
              <option key={booth} value={booth} />
            ))}
          </datalist>
          {state.fieldErrors.boothLocation ? (
            <p className={fieldErrorClass}>{state.fieldErrors.boothLocation}</p>
          ) : null}
        </div>
      ) : null}

      <div className={fieldClass}>
        <label className={labelClass} htmlFor="connectionType">
          Connection Type
        </label>
        <select
          id="connectionType"
          name="connectionType"
          defaultValue={lead?.connectionType ?? CONNECTION_TYPE_ORDER[0]}
          className={inputClass}
        >
          {CONNECTION_TYPE_ORDER.map((value) => (
            <option key={value} value={value}>
              {CONNECTION_TYPE_LABELS[value]}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className={fieldClass}>
          <label className={labelClass} htmlFor="salesPersonId">
            Sales person
          </label>
          <select
            id="salesPersonId"
            name="salesPersonId"
            defaultValue={lead?.salesPersonId ?? ""}
            className={inputClass}
          >
            <option value="">— বাছাই করুন —</option>
            {salesPeople.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.name}
              </option>
            ))}
          </select>
        </div>
        <div className={fieldClass}>
          <label className={labelClass} htmlFor="status">
            Status
          </label>
          <select
            id="status"
            name="status"
            defaultValue={lead?.status ?? LEAD_STATUS_ORDER[0]}
            className={inputClass}
          >
            {LEAD_STATUS_ORDER.map((value) => (
              <option key={value} value={value}>
                {LEAD_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className={fieldClass}>
          <label className={labelClass} htmlFor="followUpDate">
            Follow-up date
          </label>
          <input
            id="followUpDate"
            name="followUpDate"
            type="date"
            defaultValue={toDateInputValue(lead?.followUpDate ?? null)}
            className={inputClass}
          />
        </div>
        <div className={fieldClass}>
          <label className={labelClass} htmlFor="value">
            Probable sale (Tk)
          </label>
          <input
            id="value"
            name="value"
            type="number"
            min={0}
            step={1}
            defaultValue={lead?.value ?? ""}
            placeholder="1000"
            className={inputClass}
          />
        </div>
      </div>

      <div className={fieldClass}>
        <label className={labelClass} htmlFor="notes">
          Notes
        </label>
        <input
          id="notes"
          name="notes"
          defaultValue={lead?.notes ?? ""}
          placeholder="ঐচ্ছিক"
          className={inputClass}
        />
      </div>

      {state.error ? (
        <Callout tone="error" role="alert">
          {state.error}
        </Callout>
      ) : null}

      <div className="mt-2 flex justify-end gap-3">
        <Button type="submit" variant="primary" disabled={blockSubmit}>
          {isPending ? "..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}
