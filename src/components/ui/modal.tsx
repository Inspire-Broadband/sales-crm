"use client";

import * as Dialog from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { Button } from "./button";
import { cn } from "./cn";
import { CloseIcon } from "./icons";

/**
 * Modal/Dialog primitive (Task 13), built on `@radix-ui/react-dialog`.
 *
 * The prototype's modals (`.overlay` / `.modal`, and the hand-rolled
 * `fixed inset-0` dialogs earlier tasks copied from it) were divs with
 * `role="dialog"` painted on top. They did not trap focus, did not close
 * on Escape, did not return focus to the trigger, and left the page behind
 * them reachable by Tab and readable by screen readers. Radix's Dialog
 * handles all of that: focus trap + restore, Escape, outside-click,
 * `aria-modal` plus `aria-labelledby`/`aria-describedby` wiring, and
 * `inert`-style background hiding.
 *
 * Controlled-only (`open`/`onOpenChange`) because every consumer in this
 * app already owns the open state — a `useActionState` form that closes
 * itself on success, or a confirm flow that closes after the action
 * resolves.
 */
export interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  /** Footer row, right-aligned. Usually a cancel + confirm pair. */
  footer?: ReactNode;
  /** Rendered as a `<form>` when given, so footer submit buttons work. */
  formAction?: (formData: FormData) => void;
  className?: string;
}

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  formAction,
  className,
}: ModalProps) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <Dialog.Title className="text-lg font-semibold text-ink">{title}</Dialog.Title>
          {description ? (
            <Dialog.Description className="mt-1 text-xs text-muted">
              {description}
            </Dialog.Description>
          ) : null}
        </div>
        <Dialog.Close asChild>
          <button
            type="button"
            aria-label="বন্ধ করুন"
            className="-mr-1 -mt-1 inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-paper hover:text-ink [&_svg]:size-4"
          >
            <CloseIcon />
          </button>
        </Dialog.Close>
      </div>

      <div className="mt-4 flex flex-col gap-3.5">{children}</div>

      {footer ? <div className="mt-5 flex flex-wrap justify-end gap-2">{footer}</div> : null}
    </>
  );

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/45 p-5" />
        <Dialog.Content
          /*
           * Radix conveys modality by marking every sibling of the portal
           * `aria-hidden` (verified in the browser: all six body-level
           * siblings pick it up while a dialog is open), which is the more
           * robust of the two mechanisms. `aria-modal` is added on top
           * because the ARIA APG prescribes it for `role="dialog"` and some
           * assistive tech keys off it specifically.
           */
          aria-modal="true"
          className={cn(
            "fixed left-1/2 top-1/2 z-50 max-h-[88vh] w-[min(30rem,calc(100vw-2.5rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-line bg-card px-6 py-5 shadow-[0_24px_60px_rgba(18,33,59,0.22)]",
            className,
          )}
        >
          {formAction ? (
            <form action={formAction} className="contents">
              {body}
            </form>
          ) : (
            body
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Cancel button that closes the dialog — for use inside `Modal`'s `footer`. */
export function ModalCancelButton({ children = "বাতিল" }: { children?: ReactNode }) {
  return (
    <Dialog.Close asChild>
      <Button variant="ghost">{children}</Button>
    </Dialog.Close>
  );
}
