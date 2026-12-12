import { useEffect, useMemo, useState } from 'react';
import { DEFAULT_TAX_CODES } from '../shared/totals.js';
import { AppHeader } from './components/AppHeader.jsx';
import { ConfirmSubmitModal } from './components/ConfirmSubmitModal.jsx';
import { ProcessingScreen } from './components/ProcessingScreen.jsx';
import { ResultsModal } from './components/ResultsModal.jsx';
import { ReviewScreen } from './components/ReviewScreen.jsx';
import { UploadScreen } from './components/UploadScreen.jsx';
import { AlertTriangleIcon, SpinnerIcon } from './components/Icons.jsx';
import { getBootstrap, getRun, submitInvoices, uploadBatch } from './lib/api.js';
import { pluralize } from './lib/format.js';
import { prepareReviewDocuments, toSubmissionInvoice } from './lib/review.js';
import { validateInvoice } from './lib/validation.js';

function BootScreen({ status, error, onRetry }) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-4 py-20 sm:px-6 lg:px-8">
      <div className="surface-card w-full max-w-md px-6 py-10 text-center">
        {status === 'loading' ? (
          <>
            <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-pine-50 text-pine-700">
              <SpinnerIcon className="size-5" />
            </span>
            <h1 className="mt-5 font-display text-2xl tracking-[-0.025em] text-ink">Warming up</h1>
            <p className="mt-2 text-xs leading-6 text-muted">
              Connecting to the intake server and checking your configuration.
            </p>
          </>
        ) : (
          <>
            <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-danger-soft text-danger">
              <AlertTriangleIcon className="size-5" />
            </span>
            <h1 className="mt-5 font-display text-2xl tracking-[-0.025em] text-ink">
              Can’t reach the server
            </h1>
            <p role="alert" className="mt-2 text-xs leading-6 text-muted">
              {error || 'The intake server did not respond.'}
            </p>
            <button type="button" className="btn btn-primary mt-6" onClick={onRetry}>
              Try again
            </button>
          </>
        )}
      </div>
    </main>
  );
}

export default function App() {
  const [bootstrap, setBootstrap] = useState(null);
  const [bootStatus, setBootStatus] = useState('loading');
  const [bootError, setBootError] = useState(null);

  const [view, setView] = useState('upload');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [run, setRun] = useState(null);
  const [pollError, setPollError] = useState(null);

  const [reviewDocuments, setReviewDocuments] = useState([]);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [forceSubmitOpen, setForceSubmitOpen] = useState(false);
  const [results, setResults] = useState(null);

  async function loadBootstrap() {
    setBootStatus('loading');
    setBootError(null);
    try {
      const data = await getBootstrap();
      setBootstrap(data);
      setBootStatus('ready');
    } catch (error) {
      setBootError(error.message);
      setBootStatus('error');
    }
  }

  useEffect(() => {
    void loadBootstrap();
  }, []);

  function resetWorkspace() {
    setView('upload');
    setUploading(false);
    setUploadError(null);
    setRun(null);
    setPollError(null);
    setReviewDocuments([]);
    setSelectedIds(new Set());
    setExpandedIds(new Set());
    setAttemptedSubmit(false);
    setSubmitting(false);
    setSubmitError(null);
    setForceSubmitOpen(false);
  }

  function beginReview(completedRun) {
    const documents = prepareReviewDocuments(completedRun);
    setRun(completedRun);
    setReviewDocuments(documents);
    setSelectedIds(new Set());
    setExpandedIds(new Set(documents.slice(0, 1).map((document) => document.id)));
    setAttemptedSubmit(false);
    setSubmitError(null);
    setView('review');
  }

  useEffect(() => {
    if (view !== 'processing' || !run?.id) return undefined;

    let cancelled = false;
    let timer = null;

    async function tick() {
      try {
        const data = await getRun(run.id);
        if (cancelled) return;
        setPollError(null);
        if (data.run.status === 'ready') {
          beginReview(data.run);
          return;
        }
        setRun(data.run);
      } catch (error) {
        if (cancelled) return;
        setPollError(
          error.status === 404
            ? 'This batch is no longer available on the server.'
            : error.message,
        );
      }

      if (!cancelled) timer = setTimeout(tick, 1_400);
    }

    void tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [view, run?.id]);

  async function handleFiles(items) {
    setUploadError(null);
    setUploading(true);
    try {
      const formData = new FormData();
      for (const item of items) {
        formData.append('files', item.file, item.file.name);
      }
      formData.append(
        'metadata',
        JSON.stringify(items.map((item) => ({ path: item.path || item.file.name }))),
      );

      const response = await uploadBatch(formData);
      setRun(response.run);
      setPollError(null);
      setView('processing');
    } catch (error) {
      setUploadError(error.message);
    } finally {
      setUploading(false);
    }
  }

  const config = bootstrap?.config;
  const taxCodes =
    run?.taxCodes?.length > 0
      ? run.taxCodes
      : bootstrap?.taxCodes?.length > 0
        ? bootstrap.taxCodes
        : DEFAULT_TAX_CODES;
  const partners =
    run?.partners?.length > 0 ? run.partners : (bootstrap?.partners ?? []);
  const threshold = run?.confidenceThreshold ?? config?.confidenceThreshold ?? 0.85;

  const validations = useMemo(
    () =>
      Object.fromEntries(
        reviewDocuments.map((document) => [
          document.id,
          validateInvoice(document.invoice, taxCodes),
        ]),
      ),
    [reviewDocuments, taxCodes],
  );

  function toggleSelected(documentId) {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(documentId)) next.delete(documentId);
      else next.add(documentId);
      return next;
    });
  }

  function toggleExpanded(documentId) {
    setExpandedIds((previous) => {
      const next = new Set(previous);
      if (next.has(documentId)) next.delete(documentId);
      else next.add(documentId);
      return next;
    });
  }

  function toggleAll() {
    if (selectedIds.size === reviewDocuments.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(reviewDocuments.map((document) => document.id)));
    }
  }

  function updateInvoice(documentId, invoice) {
    setReviewDocuments((documents) =>
      documents.map((document) =>
        document.id === documentId ? { ...document, invoice } : document,
      ),
    );
  }

  function getSelectedDocuments() {
    return reviewDocuments.filter((document) => selectedIds.has(document.id));
  }

  async function postSelected(documentsToPost) {
    if (!run) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      const response = await submitInvoices(
        run.id,
        documentsToPost.map(toSubmissionInvoice),
      );
      setResults(response);
      resetWorkspace();
    } catch (error) {
      setSubmitting(false);
      setSubmitError(error.message);
    }
  }

  async function handleSubmit() {
    if (submitting || !run) return;
    const selectedDocuments = getSelectedDocuments();
    if (selectedDocuments.length === 0) return;

    setAttemptedSubmit(true);
    setSubmitError(null);

    const invalidDocuments = selectedDocuments.filter(
      (document) => !validations[document.id]?.valid,
    );
    if (invalidDocuments.length > 0) {
      setExpandedIds((previous) => {
        const next = new Set(previous);
        for (const document of invalidDocuments) next.add(document.id);
        return next;
      });
      setSubmitError(
        `${pluralize(
          invalidDocuments.length,
          'selected invoice',
          'selected invoices',
        )} ${invalidDocuments.length === 1 ? 'still needs' : 'still need'} attention. Fix the highlighted fields, or post anyway.`,
      );
      setForceSubmitOpen(true);
      return;
    }

    await postSelected(selectedDocuments);
  }

  function handleForceSubmit() {
    setForceSubmitOpen(false);
    const selectedDocuments = getSelectedDocuments();
    if (selectedDocuments.length === 0 || submitting) return;
    void postSelected(selectedDocuments);
  }

  const failedDocuments = (run?.documents ?? []).filter(
    (document) => document.status === 'failed',
  );

  const invalidSelectedCount = reviewDocuments.filter(
    (document) => selectedIds.has(document.id) && !validations[document.id]?.valid,
  ).length;

  let content;
  if (bootStatus !== 'ready') {
    content = <BootScreen status={bootStatus} error={bootError} onRetry={loadBootstrap} />;
  } else if (view === 'processing') {
    content = (
      <ProcessingScreen
        run={run}
        pollError={pollError}
        onCancel={resetWorkspace}
      />
    );
  } else if (view === 'review') {
    content = (
      <ReviewScreen
        run={run}
        documents={reviewDocuments}
        failedDocuments={failedDocuments}
        partners={partners}
        taxCodes={taxCodes}
        threshold={threshold}
        selectedIds={selectedIds}
        expandedIds={expandedIds}
        validations={validations}
        attemptedSubmit={attemptedSubmit}
        submitting={submitting}
        submitError={submitError}
        accountingConfigured={Boolean(config?.accountingConfigured)}
        onReset={resetWorkspace}
        onToggleSelected={toggleSelected}
        onToggleExpanded={toggleExpanded}
        onToggleAll={toggleAll}
        onChange={updateInvoice}
        onSubmit={handleSubmit}
      />
    );
  } else {
    content = (
      <UploadScreen
        config={config}
        accountingMetadata={bootstrap?.accountingMetadata}
        uploading={uploading}
        uploadError={uploadError}
        onFiles={handleFiles}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader config={config} bootStatus={bootStatus} />
      <div className="flex flex-1 flex-col">{content}</div>
      <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-[10px] text-muted sm:px-6 lg:px-8">
        <p>Invoice Intake · Mindee Extraction v2</p>
        <p className="font-mono uppercase tracking-[0.08em]">Private by default · Keys server-side</p>
      </footer>

      {results && <ResultsModal result={results} onClose={() => setResults(null)} />}
      {forceSubmitOpen && (
        <ConfirmSubmitModal
          count={invalidSelectedCount}
          onCancel={() => setForceSubmitOpen(false)}
          onConfirm={handleForceSubmit}
        />
      )}
    </div>
  );
}
