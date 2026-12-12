import { calculateTotals, taxRateMap } from '../../shared/totals.js';

function asTrimmedString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function isISODate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function asInteger(value, { nullable = false } = {}) {
  if (value === null || value === undefined || value === '') {
    return nullable ? { value: null } : { error: 'is required' };
  }
  if (typeof value === 'number') {
    return Number.isSafeInteger(value)
      ? { value }
      : { error: 'must be a whole number' };
  }
  if (typeof value === 'string' && /^[+-]?\d+$/.test(value.trim())) {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) ? { value: parsed } : { error: 'must be a whole number' };
  }
  return { error: 'must be a whole number' };
}

/**
 * Turn the editable review state into the exact output_body_example shape.
 * Totals are always recalculated from the lines and tax codes; client-provided
 * totals are never trusted.
 */
export function buildInvoicePayload(data, taxCodes) {
  const errors = [];
  const source = data && typeof data === 'object' ? data : {};

  const partnerCode = asTrimmedString(source.partner_code);
  if (!partnerCode) errors.push('Partner code is required.');

  const invoiceNumber = asTrimmedString(source.invoice_number);
  if (!invoiceNumber) errors.push('Invoice number is required.');

  const issueDate = asTrimmedString(source.issue_date);
  if (!isISODate(issueDate)) errors.push('Issue date must be a valid YYYY-MM-DD date.');

  const dueDate = asTrimmedString(source.due_date);
  if (!isISODate(dueDate)) errors.push('Due date must be a valid YYYY-MM-DD date.');

  if (isISODate(issueDate) && isISODate(dueDate) && dueDate < issueDate) {
    errors.push('Due date cannot be earlier than the issue date.');
  }

  const rates = taxRateMap(taxCodes);
  const rawLines = Array.isArray(source.lines) ? source.lines : [];
  if (rawLines.length === 0) errors.push('At least one line item is required.');

  const lines = rawLines.map((raw, index) => {
    const label = `Line ${index + 1}`;
    const line = raw && typeof raw === 'object' ? raw : {};

    const description = asTrimmedString(line.description);
    if (!description) errors.push(`${label}: description is required.`);

    const unit = asTrimmedString(line.unit);
    if (!unit) errors.push(`${label}: unit is required.`);

    const quantity = asInteger(line.quantity, { nullable: true });
    if (quantity.error) errors.push(`${label}: quantity ${quantity.error} or blank.`);

    const unitPrice = asInteger(line.unit_price, { nullable: true });
    if (unitPrice.error) errors.push(`${label}: unit price ${unitPrice.error} or blank.`);

    const amount = asInteger(line.amount);
    if (amount.error) errors.push(`${label}: amount ${amount.error}.`);

    const taxCode = asTrimmedString(line.tax_code);
    if (!taxCode) errors.push(`${label}: tax code is required.`);
    else if (!rates.has(taxCode)) errors.push(`${label}: unknown tax code "${taxCode}".`);

    return {
      description,
      quantity: quantity.value ?? null,
      unit,
      unit_price: unitPrice.value ?? null,
      amount: amount.value ?? 0,
      tax_code: taxCode,
    };
  });

  if (errors.length > 0) return { payload: null, errors, totals: null };

  const totals = calculateTotals(lines, taxCodes);
  const payload = {
    partner_code: partnerCode,
    invoice_number: invoiceNumber,
    issue_date: issueDate,
    due_date: dueDate,
    currency: 'JPY',
    lines,
    subtotal: totals.subtotal,
    tax_amount: totals.tax_amount,
    total_amount: totals.total_amount,
  };

  return { payload, errors: [], totals };
}
