import { useEffect, useRef } from 'react';
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  CheckCircleIcon,
  FileIcon,
  SpinnerIcon,
  XCircleIcon,
} from './Icons.jsx';
import { formatNumber, pluralize } from '../lib/format.js';
import { InvoiceAccordion } from './InvoiceAccordion.jsx';

function SelectAllCheckbox({ checked, indeterminate, disabled, onChange }) {
  const ref = useRef(null);

  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate && !checked;
  }, [indeterminate, checked]);

  return (
    <label className="inline-flex select-none items-center gap-2 text-[12px] font-semibold text-ink-soft">
      <input
        ref={ref}
        type="checkbox"
        className="check"
        checked={checked}
        disabled={disabled}
        onChange={onChange}
      />
      Select all
    </label>
  );
}

export function ReviewScreen({
  run,
  documents,
  failedDocuments,
  partners,
  taxCodes,
  threshold,
  selectedIds,
  expandedIds,
  validations,
  attemptedSubmit,
  submitting,
  submitError,
  accountingConfigured,
  onReset,
  onToggleSelected,
  onToggleExpanded,
  onToggleAll,
  onChange,
  onSubmit,
}) {
  const selectedCount = selectedIds.size;
  const allSelected = documents.length > 0 && selectedCount === documents.length;
  const someSelected = selectedCount > 0 && !allSelected;
  const needsReview = documents.filter(
    (document) => document.invoice.needs_attention || validations[document.id]?.valid === false,
  ).length;
  const failedCount = failedDocuments.length;

  let summaryText;
  if (documents.length === 0) {
    summaryText =
      failedCount > 0
        ? `${pluralize(failedCount, 'file')} could not be read. Clear the errors and start a new batch.`
        : 'No invoices were found in this batch.';
  } else {
    summaryText = `${pluralize(documents.length, 'invoice')} extracted`;
    if (failedCount > 0) summaryText += `, ${pluralize(failedCount, 'file')} could not be read`;
    summaryText += '. ';
    summaryText +=
      needsReview > 0
        ? `${pluralize(needsReview, 'invoice')} ${needsReview === 1 ? 'needs' : 'need'} a closer look.`
        : 'All extracted invoices are ready to post.';
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-7 sm:px-6 sm:pt-9 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <button
            type="button"
            className="btn btn-quiet -ml-2 mb-4"
            onClick={onReset}
            disabled={submitting}
          >
            <ArrowLeftIcon className="size-4" />
            Start over
          </button>
          <div className="flex items-center gap-3">
            <span className="h-px w-8 bg-pine-500/45" />
            <p className="eyebrow">Review batch</p>
          </div>
          <h1 className="mt-2 font-display text-[38px] leading-none tracking-[-0.04em] text-ink sm:text-[46px]">
            Check the details.
          </h1>
          <p className="mt-3 max-w-xl text-[13px] leading-6 text-muted sm:text-sm">{summaryText}</p>
        </div>

        {run?.logFile && (
          <div className="mt-1 hidden rounded-lg border border-line bg-surface/60 px-3 py-2 text-right sm:block">
            <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">Run log</p>
            <p className="mt-0.5 max-w-[260px] truncate font-mono text-[10px] text-ink-soft" title={run.logFile}>
              {run.logFile}
            </p>
          </div>
        )}
      </div>

      <div className="sticky top-3 z-20 mt-6 rounded-2xl border border-line-strong/80 bg-surface/90 p-2.5 shadow-[0_12px_36px_-22px_rgba(24,33,28,0.4)] backdrop-blur-md sm:p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pl-1">
            <SelectAllCheckbox
              checked={allSelected}
              indeterminate={someSelected}
              disabled={submitting || documents.length === 0}
              onChange={onToggleAll}
            />
            <span className="text-[11px] text-muted" aria-live="polite">
              {selectedCount === 0
                ? 'Select invoices to post'
                : `${pluralize(selectedCount, 'invoice')} selected`}
            </span>
            {needsReview > 0 && (
              <span className="hidden items-center gap-1.5 text-[10px] font-semibold text-danger sm:inline-flex">
                <AlertTriangleIcon className="size-3" />
                {formatNumber(needsReview)} flagged
              </span>
            )}
          </div>

          <button
            type="button"
            className="btn btn-primary w-full sm:w-auto"
            onClick={onSubmit}
            disabled={submitting || selectedCount === 0 || !accountingConfigured}
          >
            {submitting ? (
              <>
                <SpinnerIcon className="size-4" />
                Posting…
              </>
            ) : (
              <>
                Post selected{selectedCount > 0 ? ` (${formatNumber(selectedCount)})` : ''}
              </>
            )}
          </button>
        </div>
      </div>

      {!accountingConfigured && (
        <div
          role="alert"
          className="mt-4 flex gap-2.5 rounded-xl border border-attention-line bg-attention-soft px-3.5 py-3 text-[11px] leading-5 text-attention"
        >
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
          <div>
            The accounting API key is not configured. Add{' '}
            <code className="rounded bg-white/60 px-1 py-0.5 font-mono text-[10px]">
              ACCOUNTING_API_KEY
            </code>{' '}
            to <code className="rounded bg-white/60 px-1 py-0.5 font-mono text-[10px]">.env</code>{' '}
            and restart the server before posting.
          </div>
        </div>
      )}

      {submitError && (
        <div
          role="alert"
          className="mt-4 flex gap-2.5 rounded-xl border border-danger-line bg-danger-soft px-3.5 py-3 text-[11px] leading-5 text-danger"
        >
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
          <div className="min-w-0">{submitError}</div>
        </div>
      )}

      {run?.taxCodesFromApi === false && (
        <section className="mt-5 rounded-xl border border-attention-line bg-attention-soft px-3.5 py-3 text-[11px] leading-5 text-attention">
          <div className="flex items-start gap-2.5">
            <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
            <p>
              Tax codes could not be loaded from the accounting API. The fallback T10/T08 rates are
              being used for this batch; verify the tax codes before posting.
            </p>
          </div>
        </section>
      )}

      {failedDocuments.length > 0 && (
        <section className="mt-5 rounded-2xl border border-attention-line bg-attention-soft px-4 py-4 text-attention">
          <div className="flex items-start gap-2.5">
            <XCircleIcon className="mt-0.5 size-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-bold">
                {pluralize(failedDocuments.length, 'file')} couldn’t be read and will not be posted
              </p>
              <ul className="mt-2 space-y-1.5">
                {failedDocuments.map((document) => (
                  <li key={document.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <FileIcon className="size-3.5" />
                      {document.fileName}
                    </span>
                    <span className="opacity-80">{document.error?.message || 'Extraction failed.'}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {documents.length === 0 ? (
        <div className="surface-card mt-6 flex flex-col items-center px-5 py-14 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-danger-soft text-danger">
            <AlertTriangleIcon className="size-5" />
          </span>
          <h2 className="mt-4 font-display text-2xl tracking-[-0.02em] text-ink">
            Nothing could be read
          </h2>
          <p className="mt-2 max-w-sm text-xs leading-6 text-muted">
            None of the files produced an invoice result. Check the errors above, then start a new
            batch with clearer scans or supported files.
          </p>
          <button type="button" className="btn btn-secondary mt-5" onClick={onReset}>
            <ArrowLeftIcon className="size-4" />
            Back to upload
          </button>
        </div>
      ) : (
        <section className="mt-5 space-y-3">
          {documents.map((document, index) => (
            <InvoiceAccordion
              key={document.id}
              document={document}
              index={index}
              partners={partners}
              taxCodes={taxCodes}
              threshold={threshold}
              selected={selectedIds.has(document.id)}
              expanded={expandedIds.has(document.id)}
              disabled={submitting}
              validation={validations[document.id]}
              attemptedSubmit={attemptedSubmit}
              onToggleSelected={() => onToggleSelected(document.id)}
              onToggleExpanded={() => onToggleExpanded(document.id)}
              onChange={onChange}
            />
          ))}
        </section>
      )}

      {documents.length > 0 && (
        <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-[10px] text-muted">
          <p className="inline-flex items-center gap-1.5">
            <CheckCircleIcon className="size-3.5 text-pine-600" />
            Each invoice posts independently. Failures are reported without stopping the batch.
          </p>
          <p className="font-mono">{run?.logFile}</p>
        </footer>
      )}
    </main>
  );
}
