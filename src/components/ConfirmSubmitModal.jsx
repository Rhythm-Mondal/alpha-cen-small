import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangleIcon } from './Icons.jsx';
import { pluralize } from '../lib/format.js';

export function ConfirmSubmitModal({ count, onCancel, onConfirm }) {
  const cancelButtonRef = useRef(null);
  const dialogRef = useRef(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement;
    document.body.style.overflow = 'hidden';
    cancelButtonRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;

      const focusable = Array.from(
        dialogRef.current.querySelectorAll(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [onCancel]);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/35 px-0 pt-10 backdrop-blur-[2px] sm:items-center sm:px-5 sm:py-8"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-submit-title"
        aria-describedby="confirm-submit-description"
        className="animate-rise w-full max-w-lg overflow-hidden rounded-t-2xl border border-line bg-surface shadow-modal sm:rounded-2xl"
      >
        <div className="flex items-start gap-4 border-b border-line bg-surface-muted/60 px-5 py-5 sm:px-6">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-attention-soft text-attention">
            <AlertTriangleIcon className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="eyebrow">Submit anyway</p>
            <h2
              id="confirm-submit-title"
              className="mt-1 font-display text-2xl tracking-[-0.03em] text-ink"
            >
              Some invoices still need attention.
            </h2>
            <p id="confirm-submit-description" className="mt-2 text-[12px] leading-5 text-muted">
              {pluralize(count, 'selected invoice has', 'selected invoices have')} missing or
              invalid fields, such as an unmatched partner code. Posting anyway bypasses the
              client-side checks; the server will validate each invoice and report any failures in
              the results.
            </p>
          </div>
        </div>
        <div className="flex flex-col-reverse gap-3 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
          <button
            ref={cancelButtonRef}
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
          >
            Go back
          </button>
          <button type="button" className="btn btn-primary" onClick={onConfirm}>
            Post anyway
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
