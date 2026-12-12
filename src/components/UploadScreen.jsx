import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  FileIcon,
  FolderIcon,
  InfoIcon,
  LayersIcon,
  LockIcon,
  PencilIcon,
  ShieldCheckIcon,
  UploadIcon,
} from './Icons.jsx';
import { formatBytes, formatNumber, pluralize } from '../lib/format.js';
import {
  acceptedAttribute,
  isSupportedFile,
  itemsFromDataTransfer,
  itemsFromFileList,
} from '../lib/files.js';

function Step({ number, label }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex size-6 items-center justify-center rounded-full border border-line-strong bg-surface font-mono text-[10px] font-semibold text-pine-700">
        {number}
      </span>
      <span className="text-xs font-semibold text-ink-soft">{label}</span>
    </div>
  );
}

function Notice({ tone = 'amber', children }) {
  const styles =
    tone === 'danger'
      ? 'border-danger-line bg-danger-soft text-danger'
      : 'border-attention-line bg-attention-soft text-attention';
  const Icon = tone === 'danger' ? AlertTriangleIcon : InfoIcon;
  return (
    <div role={tone === 'danger' ? 'alert' : undefined} className={`flex gap-2 rounded-xl border p-3 text-xs leading-5 ${styles}`}>
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function UploadScreen({
  config,
  accountingMetadata,
  uploading,
  uploadError,
  onFiles,
}) {
  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);
  const dragDepth = useRef(0);
  const [dragActive, setDragActive] = useState(false);
  const [collecting, setCollecting] = useState(false);
  const [localError, setLocalError] = useState(null);
  const [localNotice, setLocalNotice] = useState(null);

  const setupBlocked = !config?.mindeeConfigured;
  const missingMindeeSettings = [
    !config?.mindeeApiKeyConfigured && 'MINDEE_API_KEY',
    !config?.mindeeModelConfigured && 'MINDEE_MODEL_ID',
  ].filter(Boolean);
  const busy = uploading || collecting;

  useEffect(() => {
    const input = folderInputRef.current;
    if (input) {
      input.setAttribute('webkitdirectory', '');
      input.setAttribute('directory', '');
    }
  }, []);

  useEffect(() => {
    if (uploadError) {
      setLocalError(null);
    }
  }, [uploadError]);

  function clearMessages() {
    setLocalError(null);
    setLocalNotice(null);
  }

  function validateAndSubmit(rawItems) {
    clearMessages();
    if (!rawItems || rawItems.length === 0) {
      setLocalError('No files were found. Choose a PDF, an image, or a folder containing them.');
      return;
    }

    const supported = rawItems.filter((item) => isSupportedFile(item.file, config.supportedExtensions));
    const skipped = rawItems.length - supported.length;

    if (supported.length === 0) {
      setLocalError(
        `No supported PDFs or images were found. Accepted formats: ${config.supportedExtensions
          .map((extension) => extension.slice(1).toUpperCase())
          .join(', ')}.`,
      );
      return;
    }
    if (supported.length > config.maxFiles) {
      setLocalError(
        `You selected ${formatNumber(supported.length)} invoices. Upload no more than ${formatNumber(
          config.maxFiles,
        )} at a time, or split the folder into smaller batches.`,
      );
      return;
    }

    const tooLarge = supported.find((item) => item.file.size > config.maxFileSizeBytes);
    if (tooLarge) {
      setLocalError(
        `"${tooLarge.file.name}" is ${formatBytes(tooLarge.file.size)}. Each file must be ${formatBytes(
          config.maxFileSizeBytes,
        )} or smaller.`,
      );
      return;
    }

    const totalBytes = supported.reduce((total, item) => total + item.file.size, 0);
    if (totalBytes > config.maxTotalUploadBytes) {
      setLocalError(
        `This batch is ${formatBytes(totalBytes)}. The combined limit is ${formatBytes(
          config.maxTotalUploadBytes,
        )}. Choose a smaller folder.`,
      );
      return;
    }

    if (skipped > 0) {
      setLocalNotice(
        `${pluralize(skipped, 'non-invoice file')} will be skipped. Only PDFs and images are processed.`,
      );
    }

    void onFiles(supported);
  }

  function handleFileInput(event) {
    const items = itemsFromFileList(event.target.files);
    event.target.value = '';
    if (items.length > 0) validateAndSubmit(items);
  }

  function openFilePicker() {
    if (!busy && !setupBlocked) fileInputRef.current?.click();
  }

  function openFolderPicker() {
    if (!busy && !setupBlocked) folderInputRef.current?.click();
  }

  function hasFiles(event) {
    return Array.from(event.dataTransfer?.types ?? []).includes('Files');
  }

  function handleDragEnter(event) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    if (setupBlocked || busy) return;
    dragDepth.current += 1;
    setDragActive(true);
  }

  function handleDragOver(event) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = setupBlocked || busy ? 'none' : 'copy';
  }

  function handleDragLeave(event) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    if (setupBlocked || busy) return;
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragActive(false);
  }

  async function handleDrop(event) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth.current = 0;
    setDragActive(false);
    if (setupBlocked || busy) return;
    setCollecting(true);
    clearMessages();

    try {
      const items = await itemsFromDataTransfer(event.dataTransfer);
      setCollecting(false);
      validateAndSubmit(items);
    } catch (error) {
      setCollecting(false);
      setLocalError(`Could not read the dropped items: ${error.message}`);
    }
  }

  const allExtensions = acceptedAttribute(config.supportedExtensions);
  const displayFormats = config.supportedExtensions
    .map((extension) => extension.slice(1).toUpperCase())
    .join(' · ');

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-12 sm:px-6 lg:px-8">
      <section className="grid items-center gap-10 pb-14 pt-10 sm:pt-14 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-16 lg:pb-20 lg:pt-20">
        <div className="animate-rise">
          <div className="mb-5 flex items-center gap-3">
            <span className="h-px w-8 bg-pine-500/45" />
            <p className="eyebrow">Invoice intake workspace</p>
          </div>

          <h1 className="text-balance font-display text-[clamp(2.75rem,6.3vw,4.7rem)] leading-[0.96] tracking-[-0.045em] text-ink">
            Every invoice,
            <br />
            <span className="italic text-pine-700">ready to post.</span>
          </h1>

          <p className="mt-6 max-w-[31rem] text-[15px] leading-7 text-ink-soft sm:text-base">
            Drop in a single PDF or a whole folder. Mindee extracts the details, uncertain
            fields are flagged, and you approve every record before it reaches accounting.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3.5 border-t border-line pt-6">
            <Step number="01" label="Upload" />
            <span className="hidden h-px w-4 bg-line-strong sm:block" />
            <Step number="02" label="Review" />
            <span className="hidden h-px w-4 bg-line-strong sm:block" />
            <Step number="03" label="Post" />
          </div>
        </div>

        <div className="animate-rise [animation-delay:80ms]">
          <div className="surface-card overflow-hidden">
            <div className="flex items-center justify-between gap-4 border-b border-line bg-surface-muted/70 px-5 py-3.5 sm:px-6">
              <div className="flex items-center gap-2">
                <span className="size-1.5 rounded-full bg-pine-500" aria-hidden="true" />
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-soft">
                  New batch
                </p>
              </div>
              <p className="font-mono text-[10px] text-muted">PDF · IMAGE · FOLDER</p>
            </div>

            <div className="space-y-4 p-4 sm:p-6">
              {setupBlocked && (
                <Notice tone="danger">
                  <strong className="font-semibold">Mindee is not fully configured.</strong> Add{' '}
                  {missingMindeeSettings.map((setting, index) => (
                    <span key={setting}>
                      {index > 0 && ' and '}
                      <code className="rounded bg-white/70 px-1 py-0.5 font-mono text-[11px]">
                        {setting}
                      </code>
                    </span>
                  ))}{' '}
                  to <code className="rounded bg-white/70 px-1 py-0.5 font-mono text-[11px]">.env</code>{' '}
                  and restart the server.
                </Notice>
              )}
              {!setupBlocked && config.accountingConfigured === false && (
                <Notice>
                  The accounting key is missing. You can extract and review invoices, but posting
                  is disabled until it is configured.
                </Notice>
              )}
              {config.accountingConfigured && accountingMetadata?.partnerDirectoryAvailable === false && (
                <Notice>
                  The accounting partner directory is unavailable. Partner codes can still be
                  entered manually during review.
                </Notice>
              )}
              {config.accountingConfigured && accountingMetadata?.taxCodesFromApi === false && (
                <Notice>
                  Tax codes could not be loaded from the accounting API. The fallback T10/T08
                  rates will be used for previews and submission — verify them before posting.
                </Notice>
              )}
              {(localError || uploadError) && <Notice tone="danger">{localError || uploadError}</Notice>}
              {localNotice && !localError && !uploadError && <Notice>{localNotice}</Notice>}

              <div
                onDragEnter={handleDragEnter}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`relative flex min-h-[292px] flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-8 text-center transition sm:min-h-[320px] ${
                  setupBlocked
                    ? 'border-line bg-surface-muted/50'
                    : dragActive
                      ? 'border-pine-500 bg-pine-50 shadow-[inset_0_0_0_1px_rgba(33,85,66,0.08)]'
                      : 'border-line-strong bg-[#fcfaf4] hover:border-pine-200 hover:bg-pine-50/25'
                }`}
              >
                <div
                  className={`mb-5 flex size-14 items-center justify-center rounded-2xl border shadow-sm transition ${
                    dragActive
                      ? 'scale-105 border-pine-200 bg-white text-pine-700'
                      : 'border-line bg-surface text-pine-700'
                  }`}
                >
                  {collecting ? (
                    <LayersIcon className="size-6 animate-pulse" />
                  ) : uploading ? (
                    <span className="size-5 animate-spin rounded-full border-2 border-pine-200 border-t-pine-700" />
                  ) : (
                    <UploadIcon className={`size-6 ${dragActive ? 'animate-bounce' : ''}`} />
                  )}
                </div>

                <h2 className="font-display text-[26px] leading-tight tracking-[-0.02em] text-ink">
                  {collecting
                    ? 'Reading your folder…'
                    : uploading
                      ? 'Uploading invoices…'
                      : dragActive
                        ? 'Drop to add this batch'
                        : 'Drop invoices here'}
                </h2>
                <p className="mt-2 max-w-xs text-[13px] leading-6 text-muted">
                  {setupBlocked
                    ? 'Uploads are paused until the extraction service is configured.'
                    : 'Choose individual files, or select an entire folder and its subfolders.'}
                </p>

                <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    className="btn btn-primary w-full sm:w-auto"
                    onClick={openFilePicker}
                    disabled={setupBlocked || busy}
                  >
                    <FileIcon className="size-4" />
                    Choose files
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary w-full sm:w-auto"
                    onClick={openFolderPicker}
                    disabled={setupBlocked || busy}
                  >
                    <FolderIcon className="size-4" />
                    Choose folder
                  </button>
                </div>

                <p className="mt-5 text-[11px] leading-5 text-muted">
                  {displayFormats}
                  <br />
                  {formatBytes(config.maxFileSizeBytes)} per file · up to{' '}
                  {formatNumber(config.maxFiles)} files
                </p>
              </div>

              <div className="flex items-start justify-between gap-4 px-1">
                <p className="flex items-start gap-2 text-[11px] leading-5 text-muted">
                  <LockIcon className="mt-0.5 size-3.5 shrink-0 text-pine-600" />
                  <span>Keys stay on your server. Files go to Mindee only for extraction.</span>
                </p>
                <span className="hidden shrink-0 font-mono text-[10px] uppercase tracking-[0.12em] text-muted/80 sm:block">
                  Step 1 of 3
                </span>
              </div>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={allExtensions}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={handleFileInput}
          />
          <input
            ref={folderInputRef}
            type="file"
            multiple
            accept={allExtensions}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={handleFileInput}
          />
        </div>
      </section>

      <section className="border-t border-line pt-8">
        <div className="grid gap-6 sm:grid-cols-3 sm:gap-8">
          <div className="flex gap-3">
            <ShieldCheckIcon className="mt-0.5 size-5 shrink-0 text-pine-700" />
            <div>
              <p className="text-[13px] font-semibold text-ink">Confidence you can see</p>
              <p className="mt-1 text-xs leading-5 text-muted">
                Low-confidence fields and lines are marked for review — not silently accepted.
              </p>
            </div>
          </div>
          <div className="flex gap-3">
            <PencilIcon className="mt-0.5 size-5 shrink-0 text-pine-700" />
            <div>
              <p className="text-[13px] font-semibold text-ink">Editable to the line</p>
              <p className="mt-1 text-xs leading-5 text-muted">
                Correct descriptions, quantities, prices, and tax codes before anything is posted.
              </p>
            </div>
          </div>
          <div className="flex gap-3">
            <ArrowRightIcon className="mt-0.5 size-5 shrink-0 text-pine-700" />
            <div>
              <p className="text-[13px] font-semibold text-ink">One record at a time</p>
              <p className="mt-1 text-xs leading-5 text-muted">
                Each approved invoice is posted independently, so a single failure can’t stop the rest.
              </p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
