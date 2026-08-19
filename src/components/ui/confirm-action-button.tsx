"use client";

import { useState, type ReactNode } from "react";
import { Button, IconButton } from "./button";
import { cn } from "./cn";
import { TrashIcon } from "./icons";
import { Modal, ModalCancelButton } from "./modal";

/**
 * Destructive-action trigger with a real confirmation dialog (Task 13).
 *
 * Replaces the `onSubmit={e => { if (!window.confirm(...)) e.preventDefault() }}`
 * pattern that Tasks 6-9 each copied into their own delete button.
 * `window.confirm` is a synchronous browser dialog: it cannot be styled,
 * cannot show the row's details, is suppressible by the browser, and reads
 * out of context to a screen reader. This uses the app's Radix-backed
 * `Modal` instead — focus-trapped, Escape-closable, focus returned to the
 * trigger on close.
 *
 * `action` is an already-bound Server Action (`deleteLead.bind(null, id)`),
 * passed as a prop from a Server Component. That's legal — Next serialises
 * it as an action reference, not as a function body — and it is what lets
 * the *page* keep deciding, from the `UserContext`, whether a delete
 * affordance is rendered at all.
 */
export interface ConfirmActionButtonProps {
  /** Bound Server Action; runs when the dialog is confirmed. */
  action: () => void | Promise<void>;
  /** Accessible name / visible label of the trigger. */
  triggerLabel: string;
  trigger?: "text" | "icon" | "chip";
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: string;
  /** Renders an inert placeholder instead of a working control. */
  disabledReason?: string;
  className?: string;
}

export function ConfirmActionButton({
  action,
  triggerLabel,
  trigger = "text",
  title,
  description,
  confirmLabel = "মুছে ফেলুন",
  disabledReason,
  className,
}: ConfirmActionButtonProps) {
  const [open, setOpen] = useState(false);

  if (disabledReason) {
    // Inert placeholder that keeps the column's shape. Deliberately mirrors
    // the *trigger's* footprint rather than falling back to the label text:
    // `triggerLabel` is a full sentence ("Admin — User মুছুন") sized for a
    // screen reader, so rendering it visibly blew out the actions column.
    if (trigger === "chip") {
      return (
        <span
          aria-disabled="true"
          title={disabledReason}
          className={cn("ml-1.5 font-bold text-muted opacity-30", className)}
        >
          ×
        </span>
      );
    }
    if (trigger === "icon") {
      return (
        <span
          aria-disabled="true"
          aria-label={disabledReason}
          title={disabledReason}
          className={cn(
            "inline-flex size-7 items-center justify-center rounded-lg text-muted opacity-35 [&_svg]:size-3.5",
            className,
          )}
        >
          <TrashIcon />
        </span>
      );
    }
    return (
      <span
        aria-disabled="true"
        title={disabledReason}
        className={cn("text-xs font-semibold text-muted", className)}
      >
        {triggerLabel}
      </span>
    );
  }

  return (
    <>
      {trigger === "icon" ? (
        <IconButton aria-label={triggerLabel} tone="danger" onClick={() => setOpen(true)}>
          <TrashIcon />
        </IconButton>
      ) : trigger === "chip" ? (
        <button
          type="button"
          aria-label={triggerLabel}
          onClick={() => setOpen(true)}
          className={cn(
            "ml-1.5 cursor-pointer font-bold text-muted opacity-60 transition-opacity hover:text-coral hover:opacity-100",
            className,
          )}
        >
          ×
        </button>
      ) : (
        <Button variant="ghost" size="sm" onClick={() => setOpen(true)} className={className}>
          {triggerLabel}
        </Button>
      )}

      <Modal
        open={open}
        onOpenChange={setOpen}
        title={title}
        description={description}
        formAction={action}
        footer={
          <>
            <ModalCancelButton />
            <Button type="submit" variant="danger">
              {confirmLabel}
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-soft">এই কাজটি আর ফেরানো যাবে না।</p>
      </Modal>
    </>
  );
}
