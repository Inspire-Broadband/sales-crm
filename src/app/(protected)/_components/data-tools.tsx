"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/layout";
import { DownloadIcon, UploadIcon, WarningIcon } from "@/components/ui/icons";
import { Field, inputClass } from "@/components/ui/field";
import { Modal, ModalCancelButton } from "@/components/ui/modal";
import type { DataToolsAccess } from "./nav-model";
import { navFooterItemClass } from "./nav-styles";

/**
 * Sidebar-footer data tools (Task 13) — the UI for Task 12's endpoints,
 * which shipped API-only. Mirrors the prototype's sidebar-footer menu
 * ("Excel-এ Export", "JSON ব্যাকআপ", "ব্যাকআপ Restore").
 *
 * Which rows render is decided server-side by `buildNavModel` from the
 * viewing user's permission matrix (Excel export: `EXPORT_IMPORT.read`;
 * backup: `ADMIN_USERS.read`; restore: `ADMIN_USERS.write`) — the same
 * permissions the three Route Handlers enforce, so nothing here is offered
 * that would come back a 403.
 *
 * ## The restore confirmation
 *
 * Restore wipes and replaces every table. Task 12's review explicitly
 * deferred the confirmation safeguard to whichever task built this UI, so
 * a plain OK/Cancel would miss the point — that is exactly the dialog a
 * regular user clicks through on muscle memory. Instead the confirm button
 * stays disabled until the operator types `RESTORE` verbatim, the dialog
 * names the file being restored, and the destructive action is not the
 * dialog's default-focused control.
 *
 * The route's `warning` field (returned when the restored backup does not
 * contain the operator's own account, so their credentials were preserved
 * outside the restored data) is surfaced as a persistent on-screen
 * message — Task 12 flagged this as the one response field that must not
 * be silently dropped.
 */
const CONFIRM_PHRASE = "RESTORE";

type RestoreResult =
  { kind: "success"; warning?: string } | { kind: "error"; message: string } | null;

export function DataTools({ tools }: { tools: DataToolsAccess }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [isRestoring, setIsRestoring] = useState(false);
  const [result, setResult] = useState<RestoreResult>(null);

  const anyTool = tools.excelExport || tools.jsonBackup || tools.jsonRestore;
  if (!anyTool) return null;

  function closeDialog() {
    setPendingFile(null);
    setConfirmText("");
  }

  async function runRestore() {
    if (!pendingFile || confirmText !== CONFIRM_PHRASE) return;
    setIsRestoring(true);
    setResult(null);
    try {
      const text = await pendingFile.text();
      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch {
        setResult({ kind: "error", message: "ফাইলটি বৈধ JSON নয়।" });
        return;
      }

      const response = await fetch("/api/backup/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body: { error?: string; warning?: string } = await response
        .json()
        .catch(() => ({}) as { error?: string });

      if (!response.ok) {
        setResult({
          kind: "error",
          message: body.error ?? `Restore ব্যর্থ (HTTP ${response.status})`,
        });
        return;
      }

      setResult({ kind: "success", warning: body.warning });
      closeDialog();
      router.refresh();
    } finally {
      setIsRestoring(false);
    }
  }

  return (
    <>
      <div className="mt-auto flex flex-col gap-0.5 border-t border-white/[0.12] pt-3.5">
        {tools.excelExport ? (
          <a href="/api/export/excel" download className={navFooterItemClass}>
            <DownloadIcon />
            Excel-এ Export
          </a>
        ) : null}

        {tools.jsonBackup ? (
          <a href="/api/backup" download className={navFooterItemClass}>
            <DownloadIcon />
            JSON ব্যাকআপ
          </a>
        ) : null}

        {tools.jsonRestore ? (
          <>
            <button
              type="button"
              className={navFooterItemClass}
              onClick={() => fileInputRef.current?.click()}
            >
              <UploadIcon />
              ব্যাকআপ Restore
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                setResult(null);
                setConfirmText("");
                setPendingFile(file);
                // Reset so picking the same file twice still fires onChange.
                event.target.value = "";
              }}
            />
          </>
        ) : null}
      </div>

      {result ? (
        <div className="fixed bottom-5 right-5 z-40 max-w-sm">
          <Callout
            role="status"
            tone={result.kind === "error" ? "error" : result.warning ? "warning" : "success"}
          >
            <div className="flex items-start gap-2">
              {result.kind === "error" || result.warning ? (
                <WarningIcon className="mt-0.5 size-4 shrink-0" />
              ) : null}
              <div className="min-w-0">
                {result.kind === "error" ? (
                  <p className="font-semibold">Restore ব্যর্থ হয়েছে</p>
                ) : (
                  <p className="font-semibold">Restore সম্পন্ন হয়েছে</p>
                )}
                {/*
                  A rejected restore returns the raw Zod issue list, which
                  can run to a dozen lines — capped and scrollable so it
                  stays a toast rather than covering the page, and
                  `break-words` so a long unbroken path can't force the
                  card wider than the viewport.
                */}
                <p className="mt-1 max-h-48 overflow-y-auto break-words text-xs">
                  {result.kind === "error"
                    ? result.message
                    : (result.warning ?? "সব টেবিল ব্যাকআপ ফাইল থেকে পুনরুদ্ধার করা হয়েছে।")}
                </p>
                <Button variant="ghost" size="sm" className="mt-2" onClick={() => setResult(null)}>
                  বন্ধ করুন
                </Button>
              </div>
            </div>
          </Callout>
        </div>
      ) : null}

      <Modal
        open={pendingFile !== null}
        onOpenChange={(open) => {
          if (!open) closeDialog();
        }}
        title="ব্যাকআপ থেকে Restore করবেন?"
        description="এটি এই CRM-এর সব ডেটা মুছে ফেলে ব্যাকআপ ফাইলের ডেটা বসিয়ে দেবে। এই কাজটি ফেরানো যাবে না।"
        footer={
          <>
            <ModalCancelButton />
            <Button
              variant="danger"
              disabled={confirmText !== CONFIRM_PHRASE || isRestoring}
              onClick={runRestore}
            >
              {isRestoring ? "Restore চলছে…" : "হ্যাঁ, Restore করুন"}
            </Button>
          </>
        }
      >
        <Callout tone="error">
          <div className="flex items-start gap-2">
            <WarningIcon className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-semibold">
                Leads, Customers, Sales team, Users, Roles — সবকিছু বদলে যাবে।
              </p>
              <p className="mt-1 text-xs">
                ফাইল: <span className="font-semibold break-all">{pendingFile?.name ?? ""}</span>
              </p>
            </div>
          </div>
        </Callout>

        <Field
          label={`নিশ্চিত করতে নিচে ${CONFIRM_PHRASE} টাইপ করুন`}
          htmlFor="restore-confirm"
          hint="ভুল করে ক্লিক এড়াতে এই ধাপটি বাধ্যতামূলক।"
        >
          <input
            id="restore-confirm"
            value={confirmText}
            onChange={(event) => setConfirmText(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            placeholder={CONFIRM_PHRASE}
            className={inputClass}
          />
        </Field>
      </Modal>
    </>
  );
}
