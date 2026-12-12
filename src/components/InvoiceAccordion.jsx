import { cloneElement } from 'react';
import { calculateTotals } from '../../shared/totals.js';
import { confidenceTone, formatConfidence, formatYen } from '../lib/format.js';
import { createEmptyLine } from '../lib/review.js';
import {
  AlertTriangleIcon,
  ChevronDownIcon,
  FileIcon,
  PlusIcon,
  TrashIcon,
} from './Icons.jsx';

function isLowConfidence(confidence, threshold) {
  const tone = confidenceTone(confidence, threshold);
  return tone === 'low';
}

function ConfidenceBadge({ confidence, threshold }) {
  const tone = confidenceTone(confidence, threshold);
  if (tone === 'unknown') {
    return (
      <span
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface-muted px-2.5 py-1 text-[11px] font-semibold text-muted"
        title="No confidence score was returned"
      >
        No score
      </span>
    );
  }
  if (tone === 'low') {
    return (
      <span
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-danger-line bg-danger-soft px-2.5 py-1 text-[11px] font-semibold text-danger"
        title={`Extraction confidence is below ${formatConfidence(threshold)}`}
      >
        <AlertTriangleIcon className="size-3" />
        {formatConfidence(confidence)}
      </span>
    );
  }
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-pine-100 bg-pine-50 px-2.5 py-1 text-[11px] font-semibold text-pine-800"
      title="Average extraction confidence"
    >
      <span className="size-1.5 rounded-full bg-pine-500" aria-hidden="true" />
      {formatConfidence(confidence)}
    </span>
  );
}

function MetaField({ id, label, confidence, threshold, error, hint, children, className = '' }) {
  const low = isLowConfidence(confidence, threshold);
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  const control = describedBy
    ? cloneElement(children, { 'aria-describedby': describedBy })
    : children;

  return (
    <div className={className}>
      <div className="mb-1.5 flex min-h-4 items-center justify-between gap-2">
        <label htmlFor={id} className="label">
          {label}
        </label>
        {low && (
          <span
            className="inline-flex items-center gap-1 text-[10px] font-semibold text-danger"
            title={`Extraction confidence ${formatConfidence(confidence)} — below the ${formatConfidence(
              threshold,
            )} review threshold`}
          >
            <AlertTriangleIcon className="size-3" />
            {formatConfidence(confidence)}
          </span>
        )}
      </div>
      {control}
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-[10px] font-medium text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1 text-[10px] leading-4 text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function InvoiceHeader({
  document,
  invoice,
  threshold,
  selected,
  expanded,
  disabled,
  needsAttention,
  onToggleSelected,
  onToggleExpanded,
}) {
  const panelId = `invoice-panel-${document.id}`;
  const title = invoice.invoice_number?.trim() || 'Untitled invoice';

  return (
    <div
      className={`flex items-center gap-2.5 px-3.5 py-3.5 sm:gap-3 sm:px-5 ${
        selected ? 'bg-pine-50/55' : expanded ? 'bg-surface-muted/40' : 'bg-surface'
      }`}
    >
      <label className="flex size-7 shrink-0 items-center justify-center rounded-md" title={`Select ${title}`}>
        <input
          type="checkbox"
          className="check"
          checked={selected}
          disabled={disabled}
          onChange={onToggleSelected}
          aria-label={`Select ${title}`}
        />
      </label>

      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus-visible:outline-offset-4 disabled:cursor-default"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={onToggleExpanded}
        disabled={disabled}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="truncate text-[14px] font-bold tracking-[-0.01em] text-ink sm:text-[15px]">
              {title}
            </span>
            {needsAttention && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-danger-line bg-danger-soft px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.07em] text-danger">
                Needs review
              </span>
            )}
          </div>
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
            {invoice.supplier_name && (
              <>
                <span className="max-w-[22rem] truncate font-medium text-ink-soft">
                  {invoice.supplier_name}
                </span>
                <span aria-hidden="true" className="text-line-strong">
                  /
                </span>
              </>
            )}
            <span className="inline-flex min-w-0 items-center gap-1">
              <FileIcon className="size-3 shrink-0" />
              <span className="max-w-[16rem] truncate" title={document.relativePath || document.fileName}>
                {document.fileName}
              </span>
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <ConfidenceBadge confidence={invoice.confidence} threshold={threshold} />
          <ChevronDownIcon
            className={`size-4 text-muted transition-transform duration-200 ${
              expanded ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>
    </div>
  );
}

export function InvoiceAccordion({
  document,
  index,
  partners,
  taxCodes,
  threshold,
  selected,
  expanded,
  disabled,
  validation,
  attemptedSubmit,
  onToggleSelected,
  onToggleExpanded,
  onChange,
}) {
  const invoice = document.invoice;
  const lines = invoice.lines;
  const totals = calculateTotals(lines, taxCodes);
  const panelId = `invoice-panel-${document.id}`;
  const idPrefix = `invoice-${document.id}`;

  const lowConfidenceFields = [
    invoice.field_confidence?.invoice_number,
    invoice.field_confidence?.date,
    invoice.field_confidence?.due_date,
    invoice.field_confidence?.supplier_name,
  ].filter((confidence) => isLowConfidence(confidence, threshold));

  const lowConfidenceLines = lines.filter(
    (line) => isLowConfidence(line.confidence, threshold) || line.needs_attention,
  );
  const needsAttention =
    invoice.needs_attention ||
    validation.valid === false ||
    lowConfidenceLines.length > 0;

  function updateField(field, value) {
    onChange(document.id, { ...invoice, [field]: value });
  }

  function updatePartner(value) {
    const partner = partners.find((entry) => entry.partner_code === value);
    onChange(document.id, {
      ...invoice,
      partner_code: value,
      partner_name: partner?.name ?? '',
    });
  }

  function updateLine(lineKey, field, value) {
    onChange(document.id, {
      ...invoice,
      lines: invoice.lines.map((line) =>
        line.key === lineKey ? { ...line, [field]: value } : line,
      ),
    });
  }

  function addLine() {
    const taxCode = taxCodes[0]?.tax_code ?? 'T10';
    onChange(document.id, {
      ...invoice,
      lines: [...invoice.lines, createEmptyLine(taxCode)],
    });
  }

  function removeLine(lineKey) {
    onChange(document.id, {
      ...invoice,
      lines: invoice.lines.filter((line) => line.key !== lineKey),
    });
  }

  const knownPartner = partners.some((partner) => partner.partner_code === invoice.partner_code);
  const fieldError = (name) => validation.fields[name];

  const lowClass = (confidence) =>
    isLowConfidence(confidence, threshold) ? 'border-danger-line bg-danger-soft/35' : '';

  return (
    <article
      className={`animate-rise overflow-hidden rounded-2xl border bg-surface transition-shadow ${
        needsAttention
          ? 'border-danger-line shadow-[0_1px_2px_rgba(180,35,24,0.04),0_18px_44px_-32px_rgba(180,35,24,0.28)]'
          : 'border-line shadow-[0_1px_2px_rgba(35,42,36,0.03)]'
      }`}
      aria-label={`Invoice ${index + 1}`}
    >
      <InvoiceHeader
        document={document}
        invoice={invoice}
        threshold={threshold}
        selected={selected}
        expanded={expanded}
        disabled={disabled}
        needsAttention={needsAttention}
        onToggleSelected={onToggleSelected}
        onToggleExpanded={onToggleExpanded}
      />

      {expanded && (
        <div
          id={panelId}
          className="animate-fade border-t border-line bg-[#fffefb] px-4 py-5 sm:px-5 sm:py-6"
          role="region"
          aria-label={`Invoice details for ${invoice.invoice_number || document.fileName}`}
        >
          {invoice.warnings.length > 0 && (
            <div className="mb-5 flex gap-2.5 rounded-xl border border-attention-line bg-attention-soft px-3.5 py-3 text-attention">
              <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em]">
                  Check these extracted details
                </p>
                <ul className="mt-1 space-y-0.5 text-[11px] leading-5">
                  {invoice.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="eyebrow">Invoice details</p>
              <p className="mt-1 text-[11px] text-muted">
                Correct the header fields and line items before posting.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="chip">JPY</span>
              {lowConfidenceFields.length > 0 && (
                <span className="chip border-danger-line bg-danger-soft text-danger">
                  <AlertTriangleIcon className="size-3" />
                  {lowConfidenceFields.length} low-confidence {lowConfidenceFields.length === 1 ? 'field' : 'fields'}
                </span>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetaField
              id={`${idPrefix}-partner`}
              label="Partner code"
              confidence={invoice.field_confidence?.supplier_name}
              threshold={threshold}
              error={fieldError('partner_code')}
              hint={
                !invoice.partner_code
                  ? partners.length > 0
                    ? invoice.supplier_name
                      ? 'Choose the matching accounting partner.'
                      : 'No supplier was extracted — choose the partner manually.'
                    : 'Enter the partner code manually.'
                  : undefined
              }
            >
              {partners.length > 0 ? (
                <select
                  id={`${idPrefix}-partner`}
                  className={`select ${fieldError('partner_code') ? 'input-error' : lowClass(invoice.field_confidence?.supplier_name)}`}
                  value={invoice.partner_code}
                  onChange={(event) => updatePartner(event.target.value)}
                  disabled={disabled}
                  aria-invalid={Boolean(fieldError('partner_code'))}
                >
                  <option value="">Select partner…</option>
                  {!knownPartner && invoice.partner_code && (
                    <option value={invoice.partner_code}>
                      {invoice.partner_code}
                      {invoice.partner_name ? ` — ${invoice.partner_name}` : ''}
                    </option>
                  )}
                  {partners.map((partner) => (
                    <option key={partner.partner_code} value={partner.partner_code}>
                      {partner.partner_code}
                      {partner.name ? ` — ${partner.name}` : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={`${idPrefix}-partner`}
                  className={`input ${fieldError('partner_code') ? 'input-error' : lowClass(invoice.field_confidence?.supplier_name)}`}
                  value={invoice.partner_code}
                  onChange={(event) => updateField('partner_code', event.target.value)}
                  placeholder="e.g. P-1001"
                  disabled={disabled}
                  aria-invalid={Boolean(fieldError('partner_code'))}
                />
              )}
            </MetaField>

            <MetaField
              id={`${idPrefix}-number`}
              label="Invoice number"
              confidence={invoice.field_confidence?.invoice_number}
              threshold={threshold}
              error={fieldError('invoice_number')}
            >
              <input
                id={`${idPrefix}-number`}
                className={`input ${fieldError('invoice_number') ? 'input-error' : lowClass(invoice.field_confidence?.invoice_number)}`}
                value={invoice.invoice_number}
                onChange={(event) => updateField('invoice_number', event.target.value)}
                placeholder="Invoice number"
                disabled={disabled}
                aria-invalid={Boolean(fieldError('invoice_number'))}
              />
            </MetaField>

            <MetaField
              id={`${idPrefix}-issue-date`}
              label="Issue date"
              confidence={invoice.field_confidence?.date}
              threshold={threshold}
              error={fieldError('issue_date')}
            >
              <input
                id={`${idPrefix}-issue-date`}
                type="date"
                className={`input ${fieldError('issue_date') ? 'input-error' : lowClass(invoice.field_confidence?.date)}`}
                value={invoice.issue_date}
                onChange={(event) => updateField('issue_date', event.target.value)}
                disabled={disabled}
                aria-invalid={Boolean(fieldError('issue_date'))}
              />
            </MetaField>

            <MetaField
              id={`${idPrefix}-due-date`}
              label="Due date"
              confidence={invoice.field_confidence?.due_date}
              threshold={threshold}
              error={fieldError('due_date')}
            >
              <input
                id={`${idPrefix}-due-date`}
                type="date"
                className={`input ${fieldError('due_date') ? 'input-error' : lowClass(invoice.field_confidence?.due_date)}`}
                value={invoice.due_date}
                onChange={(event) => updateField('due_date', event.target.value)}
                disabled={disabled}
                aria-invalid={Boolean(fieldError('due_date'))}
              />
            </MetaField>
          </div>

          <div className="mt-7">
            <div className="mb-2.5 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-[13px] font-bold text-ink">Line items</h3>
                <p className="mt-0.5 text-[10px] text-muted">
                  Edit any cell. Amounts are in JPY.
                </p>
              </div>
              {lowConfidenceLines.length > 0 && (
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-danger">
                  <AlertTriangleIcon className="size-3" />
                  {lowConfidenceLines.length} {lowConfidenceLines.length === 1 ? 'line needs' : 'lines need'} review
                </span>
              )}
            </div>

            <div className="overflow-hidden rounded-xl border border-line bg-surface">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[880px] border-collapse text-left">
                  <thead className="text-center">
                    <tr className="border-b border-line bg-surface-muted/80 text-[9px] font-bold uppercase tracking-[0.1em] text-muted">
                      <th scope="col" className="w-10 px-3 py-2.5 font-bold">
                        #
                      </th>
                      <th scope="col" className="px-2 py-2.5 font-bold text-left">
                        Description
                      </th>
                      <th scope="col" className="w-[82px] px-2 py-2.5 font-bold">
                        Qty
                      </th>
                      <th scope="col" className="w-[88px] px-2 py-2.5 font-bold">
                        Unit
                      </th>
                      <th scope="col" className="w-[132px] px-2 py-2.5 font-bold">
                        Unit price
                      </th>
                      <th scope="col" className="w-[132px] px-2 py-2.5 font-bold">
                        Amount
                      </th>
                      <th scope="col" className="w-[104px] px-2 py-2.5 font-bold">
                        Tax code
                      </th>
                      <th scope="col" className="w-[76px] px-2 py-2.5 font-bold">
                        Conf.
                      </th>
                      <th scope="col" className="w-10 px-2 py-2.5">
                        <span className="sr-only">Remove line</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {lines.map((line, lineIndex) => {
                      const lineValidation = validation.lineErrors[line.key] ?? {};
                      const low =
                        isLowConfidence(line.confidence, threshold) || line.needs_attention;
                      return (
                        <tr key={line.key} className={low ? 'bg-danger-soft/55' : 'bg-surface'}>
                          <td className="relative px-3 py-2 align-middle">
                            {low && (
                              <span
                                className="absolute inset-y-2 left-0 w-0.5 rounded-r-full bg-danger/70"
                                aria-hidden="true"
                              />
                            )}
                            <span className="font-mono text-[10px] font-semibold text-muted">
                              {String(lineIndex + 1).padStart(2, '0')}
                            </span>
                          </td>
                          <td className="px-1.5 py-1.5">
                            <input
                              className={`cell-input ${lineValidation.description ? 'cell-input-error' : ''}`}
                              value={line.description}
                              onChange={(event) => updateLine(line.key, 'description', event.target.value)}
                              aria-label={`Line ${lineIndex + 1} description`}
                              aria-invalid={Boolean(lineValidation.description)}
                              placeholder="Description"
                              disabled={disabled}
                            />
                          </td>
                          <td className="px-1.5 py-1.5">
                            <input
                              type="number"
                              step="1"
                              className={`cell-input text-right tabular-nums ${
                                lineValidation.quantity ? 'cell-input-error' : ''
                              }`}
                              value={line.quantity ?? ''}
                              onChange={(event) => updateLine(line.key, 'quantity', event.target.value)}
                              aria-label={`Line ${lineIndex + 1} quantity`}
                              aria-invalid={Boolean(lineValidation.quantity)}
                              placeholder="—"
                              disabled={disabled}
                            />
                          </td>
                          <td className="px-1.5 py-1.5">
                            <input
                              className={`cell-input ${lineValidation.unit ? 'cell-input-error' : ''}`}
                              value={line.unit}
                              onChange={(event) => updateLine(line.key, 'unit', event.target.value)}
                              aria-label={`Line ${lineIndex + 1} unit`}
                              aria-invalid={Boolean(lineValidation.unit)}
                              placeholder="pcs"
                              disabled={disabled}
                            />
                          </td>
                          <td className="px-1.5 py-1.5">
                            <div className="relative">
                              <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-muted">
                                ¥
                              </span>
                              <input
                                type="number"
                                step="1"
                                className={`cell-input pl-5 text-right tabular-nums ${
                                  lineValidation.unit_price ? 'cell-input-error' : ''
                                }`}
                                value={line.unit_price ?? ''}
                                onChange={(event) =>
                                  updateLine(line.key, 'unit_price', event.target.value)
                                }
                                aria-label={`Line ${lineIndex + 1} unit price in yen`}
                                aria-invalid={Boolean(lineValidation.unit_price)}
                                placeholder="—"
                                disabled={disabled}
                              />
                            </div>
                          </td>
                          <td className="px-1.5 py-1.5">
                            <div className="relative">
                              <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-muted">
                                ¥
                              </span>
                              <input
                                type="number"
                                step="1"
                                className={`cell-input pl-5 text-right font-medium tabular-nums ${
                                  lineValidation.amount ? 'cell-input-error' : ''
                                }`}
                                value={line.amount ?? ''}
                                onChange={(event) => updateLine(line.key, 'amount', event.target.value)}
                                aria-label={`Line ${lineIndex + 1} amount in yen`}
                                aria-invalid={Boolean(lineValidation.amount)}
                                placeholder="0"
                                disabled={disabled}
                              />
                            </div>
                          </td>
                          <td className="px-1.5 py-1.5">
                            <select
                              className={`cell-input pr-7 ${lineValidation.tax_code ? 'cell-input-error' : ''}`}
                              value={line.tax_code}
                              onChange={(event) => updateLine(line.key, 'tax_code', event.target.value)}
                              aria-label={`Line ${lineIndex + 1} tax code`}
                              aria-invalid={Boolean(lineValidation.tax_code)}
                              disabled={disabled}
                            >
                              {taxCodes.map((code) => (
                                <option key={code.tax_code} value={code.tax_code}>
                                  {code.tax_code}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-2 py-1.5 text-right">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold tabular-nums ${
                                isLowConfidence(line.confidence, threshold) ? 'text-danger' : 'text-muted'
                              }`}
                              title={
                                line.confidence === null
                                  ? 'No line confidence score'
                                  : `Line extraction confidence ${line.confidence_label ?? formatConfidence(line.confidence)}`
                              }
                            >
                              {isLowConfidence(line.confidence, threshold) && (
                                <AlertTriangleIcon className="size-3" />
                              )}
                              {line.confidence_label ?? formatConfidence(line.confidence)}
                            </span>
                          </td>
                          <td className="px-1.5 py-1.5 text-right">
                            <button
                              type="button"
                              className="icon-button size-7 text-muted hover:bg-danger-soft hover:text-danger"
                              onClick={() => removeLine(line.key)}
                              aria-label={`Remove line ${lineIndex + 1}`}
                              disabled={disabled}
                            >
                              <TrashIcon className="size-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {lines.length === 0 && (
                <div className="border-t border-line px-4 py-6 text-center text-xs text-muted">
                  No line items yet. Add a line to continue.
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-muted/50 px-3 py-2.5">
                <button
                  type="button"
                  className="btn btn-quiet btn-sm text-pine-800"
                  onClick={addLine}
                  disabled={disabled}
                >
                  <PlusIcon className="size-3.5" />
                  Add line
                </button>
                <p className="pr-1 text-[10px] text-muted">
                  {lines.length} {lines.length === 1 ? 'line' : 'lines'} · amounts in JPY
                </p>
              </div>
            </div>

            {validation.fields.lines && (
              <p className="mt-1.5 text-[10px] font-medium text-danger">{validation.fields.lines}</p>
            )}
          </div>

          <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <p className="max-w-sm text-[10px] leading-5 text-muted">
              Subtotal, tax, and total are recalculated from the line amounts and tax codes when
              submitted. {attemptedSubmit ? 'Check highlighted fields before trying again.' : ''}
            </p>
            <dl className="w-full shrink-0 rounded-xl border border-line bg-surface px-4 py-3 sm:w-[268px]">
              <div className="flex items-center justify-between gap-6 py-1 text-[11px]">
                <dt className="text-muted">Subtotal</dt>
                <dd className="font-medium tabular-nums text-ink">{formatYen(totals.subtotal)}</dd>
              </div>
              <div className="flex items-center justify-between gap-6 py-1 text-[11px]">
                <dt className="text-muted">Tax</dt>
                <dd className="font-medium tabular-nums text-ink">{formatYen(totals.tax_amount)}</dd>
              </div>
              <div className="mt-1 flex items-center justify-between gap-6 border-t border-line pt-2.5">
                <dt className="text-[12px] font-semibold text-ink">Total</dt>
                <dd className="text-[15px] font-bold tabular-nums text-pine-800">
                  {formatYen(totals.total_amount)}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </article>
  );
}
