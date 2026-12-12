import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  FileIcon,
  LockIcon,
  XCircleIcon,
  XIcon,
} from './Icons.jsx';
import { formatNumber, pluralize } from '../lib/format.js';

function ResultRow({ result, success }) {
  return (
    <li className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
      <span
        className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full ${
          success ? 'bg-pine-50 text-pine-700' : 'bg-danger-soft text-danger'
        }`}
      >
        {success ? <CheckCircleIcon className="size-4" /> : <XCircleIcon className="size-4" />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="min-w-0 truncate text-[12px] font-semibold text-ink" title={result.fileName}>
            {result.fileName}
          </p>
          {typeof result.status === 'number' && (
            <span className="shrink-0 font-mono text-[9px] text-muted">HTTP {result.status}</span>
          )}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] leading-5 text-muted">
          {result.invoiceNumber && (
            <span className="inline-flex items-center gap-1">
              <FileIcon className="size-3" />
              {result.invoiceNumber}
            </span>
          )}
          {success && result.accountingId && (
            <span>
              Saved as <span className="font-mono font-semibold text-pine-700">{result.accountingId}</span>
            </span>
          )}
          {!success && result.errorCode && (
            <span className="font-mono text-danger/80">{result.errorCode}</span>
          )}
        </div>
        {!success && (
          <p className="mt-1 text-[11px] leading-5 text-danger/90">
            {result.errorMessage || 'This invoice could not be posted.'}
          </p>
        )}
      </div>
    </li>
  );
}

export function ResultsModal({ result, onClose }) {
  const closeButtonRef = useRef(null);
  const dialogRef = useRef(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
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
  }, [onClose]);

  if (!result) return null;

  const { summary, results, logFile } = result;
  const successful = results.filter((entry) => entry.success);
  const failed = results.filter((entry) => !entry.success);
  const allSucceeded = summary.failed === 0;
  const allFailed = summary.successful === 0;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/35 px-0 pt-10 backdrop-blur-[2px] sm:items-center sm:px-5 sm:py-8"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="results-title"
        aria-describedby="results-description"
        className="animate-rise max-h-[92vh] w-full max-w-2xl overflow-hidden rounded-t-2xl border border-line bg-surface shadow-modal sm:rounded-2xl"
      >
        <div className="relative border-b border-line bg-surface-muted/60 px-5 pb-5 pt-6 sm:px-7 sm:pb-6">
          <button
            ref={closeButtonRef}
            type="button"
            className="icon-button absolute right-3.5 top-3.5"
            onClick={onClose}
            aria-label="Close results"
          >
            <XIcon className="size-4" />
          </button>

          <div className="flex items-start gap-4 pr-8">
            <span
              className={`flex size-11 shrink-0 items-center justify-center rounded-full ${
                allSucceeded
                  ? 'bg-pine-100 text-pine-800'
                  : allFailed
                    ? 'bg-danger-soft text-danger'
                    : 'bg-attention-soft text-attention'
              }`}
            >
              {allSucceeded ? (
                <CheckCircleIcon className="size-5" />
              ) : (
                <AlertTriangleIcon className="size-5" />
              )}
            </span>
            <div className="min-w-0">
              <p className="eyebrow">Submission complete</p>
              <h2
                id="results-title"
                className="mt-1 font-display text-[28px] leading-tight tracking-[-0.03em] text-ink sm:text-[32px]"
              >
                {allSucceeded
                  ? 'Everything was posted.'
                  : allFailed
                    ? 'Nothing was posted.'
                    : 'Some invoices need another look.'}
              </h2>
              <p id="results-description" className="mt-2 text-[12px] leading-5 text-muted">
                {allSucceeded
                  ? `${pluralize(summary.total, 'invoice')} reached the accounting API successfully.`
                  : `${formatNumber(summary.successful)} of ${pluralize(summary.total, 'invoice')} posted successfully.`}{' '}
                You’re back at the start and can begin another batch.
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-pine-100 bg-pine-50/70 px-3.5 py-2.5">
              <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-pine-700">Posted</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums text-pine-900">
                {formatNumber(summary.successful)}
              </p>
            </div>
            <div
              className={`rounded-xl border px-3.5 py-2.5 ${
                summary.failed > 0
                  ? 'border-danger-line bg-danger-soft'
                  : 'border-line bg-surface'
              }`}
            >
              <p
                className={`text-[9px] font-bold uppercase tracking-[0.1em] ${
                  summary.failed > 0 ? 'text-danger' : 'text-muted'
                }`}
              >
                Failed
              </p>
              <p
                className={`mt-0.5 text-xl font-bold tabular-nums ${
                  summary.failed > 0 ? 'text-danger' : 'text-ink'
                }`}
              >
                {formatNumber(summary.failed)}
              </p>
            </div>
          </div>
        </div>

        <div className="max-h-[44vh] overflow-y-auto">
          {successful.length > 0 && (
            <section>
              <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-surface/95 px-4 py-2.5 backdrop-blur sm:px-5">
                <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-pine-700">Posted</p>
                <p className="text-[10px] text-muted">{formatNumber(successful.length)}</p>
              </div>
              <ul className="divide-y divide-line">
                {successful.map((entry) => (
                  <ResultRow key={entry.documentId} result={entry} success />
                ))}
              </ul>
            </section>
          )}

          {failed.length > 0 && (
            <section>
              <div className="sticky top-0 z-10 flex items-center justify-between border-y border-line bg-danger-soft/95 px-4 py-2.5 backdrop-blur sm:px-5">
                <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-danger">Failed</p>
                <p className="text-[10px] text-danger/70">{formatNumber(failed.length)}</p>
              </div>
              <ul className="divide-y divide-line">
                {failed.map((entry) => (
                  <ResultRow key={entry.documentId} result={entry} success={false} />
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="border-t border-line bg-surface-muted/60 px-4 py-4 sm:px-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-2 text-[10px] leading-5 text-muted">
              <LockIcon className="mt-0.5 size-3.5 shrink-0 text-pine-600" />
              <span className="min-w-0">
                Full run log{' '}
                <span className="break-all font-mono text-ink-soft" title={logFile}>
                  {logFile}
                </span>
              </span>
            </div>
            <button type="button" className="btn btn-primary shrink-0" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
