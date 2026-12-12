import { taxRateMap } from '../../shared/totals.js';

export function isISODate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function isBlank(value) {
  return value === null || value === undefined || String(value).trim() === '';
}

function integerIssue(value, { nullable = false } = {}) {
  if (isBlank(value)) return nullable ? null : 'Required';
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) ? null : 'Use a whole number';
  }
  return /^[+-]?\d+$/.test(String(value).trim()) ? null : 'Use a whole number';
}

/**
 * Client-side mirror of the server's structural validation. The server remains
 * the source of truth; this simply lets the review screen flag what is missing.
 */
export function validateInvoice(invoice, taxCodes) {
  const fields = {};
  const lineErrors = {};
  const addFieldError = (field, message) => {
    fields[field] = message;
  };
  const addLineError = (lineKey, field, message) => {
    if (!lineErrors[lineKey]) lineErrors[lineKey] = {};
    lineErrors[lineKey][field] = message;
  };

  if (isBlank(invoice.partner_code)) addFieldError('partner_code', 'Select a partner code');
  if (isBlank(invoice.invoice_number)) addFieldError('invoice_number', 'Enter an invoice number');
  if (!isISODate(invoice.issue_date)) addFieldError('issue_date', 'Enter a valid issue date');
  if (!isISODate(invoice.due_date)) addFieldError('due_date', 'Enter a valid due date');
  if (
    isISODate(invoice.issue_date) &&
    isISODate(invoice.due_date) &&
    invoice.due_date < invoice.issue_date
  ) {
    addFieldError('due_date', 'Due date is before the issue date');
  }

  const rates = taxRateMap(taxCodes);
  const lines = Array.isArray(invoice.lines) ? invoice.lines : [];

  if (lines.length === 0) {
    fields.lines = 'Add at least one line item';
  }

  for (const line of lines) {
    if (!line.key) continue;
    if (isBlank(line.description)) addLineError(line.key, 'description', 'Required');
    if (isBlank(line.unit)) addLineError(line.key, 'unit', 'Required');
    if (integerIssue(line.amount)) addLineError(line.key, 'amount', integerIssue(line.amount));
    if (integerIssue(line.quantity, { nullable: true })) {
      addLineError(line.key, 'quantity', integerIssue(line.quantity, { nullable: true }));
    }
    if (integerIssue(line.unit_price, { nullable: true })) {
      addLineError(line.key, 'unit_price', integerIssue(line.unit_price, { nullable: true }));
    }
    if (isBlank(line.tax_code)) addLineError(line.key, 'tax_code', 'Required');
    else if (!rates.has(line.tax_code)) addLineError(line.key, 'tax_code', 'Unknown tax code');
  }

  return {
    fields,
    lineErrors,
    valid: Object.keys(fields).length === 0 && Object.keys(lineErrors).length === 0,
  };
}

export function firstValidationMessage(validation) {
  const fieldMessage = Object.values(validation.fields)[0];
  if (fieldMessage) return fieldMessage;
  const lineKey = Object.keys(validation.lineErrors)[0];
  if (lineKey) return Object.values(validation.lineErrors[lineKey])[0] ?? 'Check the line items';
  return null;
}
