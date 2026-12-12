import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  CheckIcon,
  FileIcon,
  InfoIcon,
  SpinnerIcon,
  XCircleIcon,
} from './Icons.jsx';
import { formatBytes, formatNumber, pluralize, shortPath } from '../lib/format.js';

function statusMeta(status) {
  switch (status) {
    case 'completed':
      return { label: 'Ready', className: 'text-pine-700' };
    case 'failed':
      return { label: 'Could not read', className: 'text-danger' };
    case 'processing':
      return { label: 'Reading', className: 'text-ink-soft' };
    default:
      return { label: 'Queued', className: 'text-muted' };
  }
}

function StatusMarker({ status }) {
  if (status === 'completed') {
    return (
      <span className="flex size-7 items-center justify-center rounded-full bg-pine-50 text-pine-700">
        <CheckIcon className="size-4" />
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="flex size-7 items-center justify-center rounded-full bg-danger-soft text-danger">
        <XCircleIcon className="size-4" />
      </span>
    );
  }
  if (status === 'processing') {
    return (
      <span className="flex size-7 items-center justify-center rounded-full bg-surface-muted text-pine-700">
        <SpinnerIcon className="size-4" />
      </span>
    );
  }
  return (
    <span className="flex size-7 items-center justify-center rounded-full border border-line bg-surface text-muted">
      <FileIcon className="size-3.5" />
    </span>
  );
}

export function ProcessingScreen({ run, pollError, onCancel }) {
  const documents = run?.documents ?? [];
  const total = documents.length;
  const completed = documents.filter((document) => document.status === 'completed').length;
  const failed = documents.filter((document) => document.status === 'failed').length;
  const settled = completed + failed;
  const percent = total > 0 ? Math.round((settled / total) * 100) : 0;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12 lg:px-8">
      <button type="button" className="btn btn-quiet -ml-2 mb-7" onClick={onCancel}>
        <ArrowLeftIcon className="size-4" />
        Cancel batch
      </button>

      <div className="surface-card animate-rise overflow-hidden">
        <div className="border-b border-line bg-surface-muted/60 px-5 py-4 sm:px-7 sm:py-5">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-pine-800 text-white">
              <SpinnerIcon className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="eyebrow">Batch in progress</p>
              <h1 className="mt-0.5 font-display text-2xl tracking-[-0.025em] text-ink sm:text-[28px]">
                Reading your invoices
              </h1>
            </div>
          </div>
          <p className="mt-4 max-w-xl text-[13px] leading-6 text-muted">
            Mindee is extracting each document independently. You can leave this tab open —
            the batch keeps moving in the background.
          </p>
        </div>

        <div className="p-5 sm:p-7">
          <div className="mb-2 flex items-end justify-between gap-4">
            <p className="text-xs font-semibold text-ink-soft" aria-live="polite">
              {formatNumber(settled)} of {pluralize(total, 'invoice')} processed
            </p>
            <p className="font-mono text-[11px] font-semibold text-pine-700">{percent}%</p>
          </div>
          <div
            role="progressbar"
            aria-label="Invoice extraction progress"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={settled}
            className="h-2 overflow-hidden rounded-full bg-pine-100/80"
          >
            <div
              className="h-full rounded-full bg-pine-700 transition-[width] duration-500 ease-out"
              style={{ width: `${percent}%` }}
            />
          </div>

          {pollError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-attention-line bg-attention-soft p-3.5 text-xs leading-5 text-attention"
            >
              <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
              <span>{pollError} Retrying automatically…</span>
            </div>
          )}

          <div className="mt-6 max-h-[340px] space-y-1 overflow-y-auto pr-1">
            {documents.map((document) => {
              const meta = statusMeta(document.status);
              return (
                <div
                  key={document.id}
                  className="rounded-xl px-2 py-2.5 transition hover:bg-surface-muted/60"
                >
                  <div className="flex items-center gap-3">
                    <StatusMarker status={document.status} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-ink" title={document.relativePath}>
                        {document.fileName}
                      </p>
                      {document.relativePath && document.relativePath !== document.fileName ? (
                        <p className="truncate text-[10px] text-muted" title={document.relativePath}>
                          {shortPath(document.relativePath, 62)}
                        </p>
                      ) : (
                        <p className="text-[10px] text-muted">{formatBytes(document.sizeBytes)}</p>
                      )}
                    </div>
                    <span className={`flex shrink-0 items-center gap-1.5 text-[11px] font-semibold ${meta.className}`}>
                      {document.status === 'processing' && <SpinnerIcon className="size-3" />}
                      {meta.label}
                    </span>
                  </div>
                  {document.status === 'failed' && document.error?.message && (
                    <p className="mt-1.5 pl-10 text-[11px] leading-5 text-danger/90">
                      {document.error.message}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex items-start gap-2 border-t border-line pt-4 text-[11px] leading-5 text-muted">
            <InfoIcon className="mt-0.5 size-3.5 shrink-0 text-pine-600" />
            <span>
              Each file is read in parallel with the others. A failed document is marked and the
              rest of the batch continues.
            </span>
          </div>
        </div>

        {run?.logFile && (
          <div className="flex items-center justify-between gap-4 border-t border-line bg-surface-muted/50 px-5 py-3 text-[10px] text-muted sm:px-7">
            <span>Run log</span>
            <span className="truncate font-mono" title={run.logFile}>
              {run.logFile}
            </span>
          </div>
        )}
      </div>
    </main>
  );
}
