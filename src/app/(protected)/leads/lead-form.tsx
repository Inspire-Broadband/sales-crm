"use client";

import { useActionState, useState } from "react";
import type { ConnectionType, LeadSource, LeadStatus } from "@/generated/prisma/enums";
import {
  CONNECTION_TYPE_LABELS,
  CONNECTION_TYPE_ORDER,
  LEAD_SOURCE_LABELS,
  LEAD_SOURCE_ORDER,
  LEAD_STATUS_LABELS,
  LEAD_STATUS_ORDER,
} from "@/lib/leads/constants";
import { toDateInputValue, todayAsDateInputValue } from "@/lib/format";
import { INITIAL_LEAD_FORM_STATE, type LeadFormState } from "./lead-form-state";
import { usePhoneDuplicateCheck } from "./use-phone-duplicate-check";

export interface LeadFormValues {
  id: string;
  name: string;
  phone: string;
  area: string | null;
  package: string | null;
  source: LeadSource;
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
  action: (state: LeadFormState, formData: FormData) => Promise<LeadFormState>;
  submitLabel: string;
}

const inputClass =
  "rounded border border-line bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-signal";
const labelClass = "text-sm font-medium text-ink-soft";
const fieldClass = "flex flex-col gap-1";

export function LeadForm({
  lead,
  salesPeople,
  areas = [],
  boothLocations = [],
  action,
  submitLabel,
}: LeadFormProps) {
  const [state, formAction, isPending] = useActionState(action, INITIAL_LEAD_FORM_STATE);
  const [phone, setPhone] = useState(lead?.phone ?? "");
  const [source, setSource] = useState<LeadSource>(lead?.source ?? LEAD_SOURCE_ORDER[0]);

  const phoneDuplicate = usePhoneDuplicateCheck(phone, lead?.id);
  const showBooth = source === "SALES_BOOTH";
  const blockSubmit = phoneDuplicate.duplicate || isPending;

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
          <p className="text-xs text-coral">{state.fieldErrors.entryDate}</p>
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
          <p className="text-xs text-coral">{state.fieldErrors.name}</p>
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
            <p className="text-xs text-coral">{state.fieldErrors.phone}</p>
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
        <div className="-mt-2 rounded bg-coral-tint px-3 py-2 text-xs font-semibold leading-relaxed text-coral">
          {phoneDuplicate.message}
        </div>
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
            className={inputClass}
          />
        </div>
        <div className={fieldClass}>
          <label className={labelClass} htmlFor="source">
            Lead source
          </label>
          <select
            id="source"
            name="source"
            value={source}
            onChange={(event) => setSource(event.target.value as LeadSource)}
            className={inputClass}
          >
            {LEAD_SOURCE_ORDER.map((value) => (
              <option key={value} value={value}>
                {LEAD_SOURCE_LABELS[value]}
              </option>
            ))}
          </select>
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
            <p className="text-xs text-coral">{state.fieldErrors.boothLocation}</p>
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
        <div role="alert" className="rounded bg-coral-tint px-3 py-2 text-sm text-coral">
          {state.error}
        </div>
      ) : null}

      <div className="mt-2 flex justify-end gap-3">
        <button
          type="submit"
          disabled={blockSubmit}
          title={phoneDuplicate.duplicate ? "এই ফোন নম্বর দিয়ে ইতিমধ্যে একটি Lead আছে" : undefined}
          className="rounded bg-signal px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? "..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
