"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { HoldButton } from "./motion";
export default function ConfirmDialog({
  title,
  children,
  action = "Delete",
  cancelLabel = "Cancel",
  busy = false,
  confirmDisabled = false,
  hold = false,
  onConfirm,
  onClose,
}: {
  title: string;
  children: ReactNode;
  action?: string;
  cancelLabel?: string;
  busy?: boolean;
  confirmDisabled?: boolean;
  hold?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.showModal();
    cancel.current?.focus();
    return () => previous?.focus();
  }, []);
  return (
    <dialog
      className="editor-dialog"
      aria-labelledby="confirm-title"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
    >
      <h2 id="confirm-title">{title}</h2>
      {children}
      <div className="trip-toolbar">
        <button
          className="button secondary"
          ref={cancel}
          disabled={busy}
          onClick={onClose}
        >
          {cancelLabel}
        </button>
        {hold ? (
          <HoldButton
            className="button danger"
            holdMs={900}
            disabled={busy || confirmDisabled}
            onConfirm={onConfirm}
          >
            {busy ? "Working…" : action}
          </HoldButton>
        ) : (
          <button
            className="button"
            disabled={busy || confirmDisabled}
            onClick={onConfirm}
          >
            {busy ? "Working…" : action}
          </button>
        )}
      </div>
      {hold && (
        <small className="hold-hint">
          Press and hold {action.toLowerCase()} to confirm.
        </small>
      )}
    </dialog>
  );
}
