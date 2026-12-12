import { DEFAULT_TAX_CODES, normalizeTaxCodes } from '../../shared/totals.js';

const CONFIDENCE_SCORES = {
  certain: 1,
  high: 0.9,
  medium: 0.7,
  low: 0.4,
};

const FIELD_ALIASES = {
  invoiceNumber: [
    'invoice_number',
    'invoice_no',
    'invoice_id',
    'invoice_reference',
    'invoice_ref',
    'bill_number',
    'document_number',
    'number',
  ],
  issueDate: [
    'issue_date',
    'invoice_date',
    'date_of_issue',
    'issued_date',
    'date',
  ],
  dueDate: ['due_date', 'payment_due_date', 'due_on', 'duedate'],
  supplierName: [
    'supplier_name',
    'supplier',
    'vendor_name',
    'vendor',
    'seller_name',
    'seller',
    'merchant_name',
    'company_name',
  ],
  supplierRegistrations: [
    'supplier_company_registrations',
    'supplier_company_registration',
    'supplier_registration_number',
    'supplier_registration',
    'registration_number',
    'company_registration_number',
  ],
  currency: ['currency', 'currency_code', 'invoice_currency'],
  totalAmount: [
    'total_amount',
    'total',
    'grand_total',
    'invoice_total',
    'amount_due',
    'total_incl_tax',
    'total_including_tax',
    'total_gross',
  ],
  subtotal: [
    'subtotal',
    'sub_total',
    'subtotal_amount',
    'net_amount',
    'total_net',
    'taxable_amount',
  ],
  taxAmount: [
    'tax_amount',
    'total_tax',
    'tax_total',
    'tax',
    'vat_amount',
    'consumption_tax',
  ],
  taxRate: ['tax_rate', 'tax_percent', 'tax_percentage', 'vat_rate', 'taxrate'],
  taxCode: ['tax_code', 'tax_category', 'tax_type', 'tax_class', 'taxclass'],
  partnerCode: ['partner_code', 'partner_id', 'vendor_code', 'supplier_code'],
  lineItems: [
    'line_items',
    'lineitems',
    'lines',
    'invoice_lines',
    'invoice_items',
    'invoiceitems',
    'items',
  ],
};

const LINE_ALIASES = {
  description: [
    'description',
    'item_description',
    'line_description',
    'product_description',
    'product_name',
    'name',
    'item',
    'particulars',
    'detail',
  ],
  quantity: ['quantity', 'qty', 'units', 'count'],
  unit: ['unit', 'unit_measure', 'unit_of_measure', 'uom', 'measure'],
  unitPrice: ['unit_price', 'unit_cost', 'price', 'rate'],
  amount: [
    'amount',
    'total_amount',
    'total_price',
    'line_total',
    'line_amount',
    'extended_price',
    'gross_amount',
    'total',
    'net_amount',
  ],
  taxCode: ['tax_code', 'tax_category', 'tax_type', 'tax_class'],
  taxRate: ['tax_rate', 'tax_percent', 'tax_percentage', 'vat_rate', 'taxrate'],
};

const CANONICAL_LABELS = {
  certain: 'Certain',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

function clampConfidence(value) {
  return Math.min(1, Math.max(0, value));
}

function toConfidence(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? clampConfidence(value) : null;
  }
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(CONFIDENCE_SCORES, normalized)) {
      return CONFIDENCE_SCORES[normalized];
    }
    const numeric = Number(normalized);
    if (Number.isFinite(numeric) && numeric > 0 && numeric <= 1) return numeric;
  }
  return null;
}

function toConfidenceLabel(value) {
  if (typeof value !== 'string') return null;
  return CANONICAL_LABELS[value.trim().toLowerCase()] ?? null;
}

function normalizeFieldName(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isSimpleField(field) {
  return isObject(field) && Object.prototype.hasOwnProperty.call(field, 'value');
}

function isObjectField(field) {
  return isObject(field) && isObject(field.fields);
}

function isListField(field) {
  return isObject(field) && Array.isArray(field.items);
}

function toText(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function toNumberOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;

  const cleaned = value
    .normalize('NFKC')
    .replace(/,/g, '')
    .replace(/[¥￥$€£\s]/g, '');
  const match = cleaned.match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

function parsePercent(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const match = value.normalize('NFKC').match(/-?\d+(?:[.,]\d+)?/);
  return match ? Number(match[0].replace(',', '.')) : null;
}

function normalizeDateValue(value) {
  const text = toText(value);
  if (!text) return '';

  const isoMatch = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  const slashMatch = text.match(/^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/);
  const match = isoMatch ?? slashMatch;
  if (!match) return '';

  const [, year, month, day] = match;
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const parsed = new Date(`${iso}T00:00:00Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === iso
    ? iso
    : '';
}

function indexFields(fields, depth = 0, out = []) {
  if (!isObject(fields) || depth > 3) return out;

  const nested = [];
  for (const [key, field] of Object.entries(fields)) {
    out.push({ key, normalizedKey: normalizeFieldName(key), field, depth });
    if (isObjectField(field) && depth < 3) {
      nested.push(field.fields);
    }
  }

  for (const childFields of nested) indexFields(childFields, depth + 1, out);
  return out;
}

function fieldByAliases(index, aliases) {
  const normalizedAliases = new Set(aliases.map(normalizeFieldName));
  return index.find((entry) => normalizedAliases.has(entry.normalizedKey)) ?? null;
}

function fieldParts(entry) {
  const field = entry?.field;
  return {
    value: isSimpleField(field) ? field.value : null,
    confidence: toConfidence(field?.confidence),
    confidenceLabel: toConfidenceLabel(field?.confidence),
    field,
    entry,
  };
}

function objectFieldParts(field, aliases) {
  if (!isObjectField(field)) return fieldParts({ field });
  const childIndex = indexFields(field.fields);
  const child = fieldByAliases(childIndex, aliases);
  return {
    ...fieldParts(child),
    confidence: toConfidence(child?.field?.confidence ?? field.confidence),
    confidenceLabel: toConfidenceLabel(child?.field?.confidence ?? field.confidence),
  };
}

function readSupplierName(index) {
  const direct = fieldByAliases(index, FIELD_ALIASES.supplierName);
  if (!direct) return fieldParts(null);

  if (isObjectField(direct.field)) {
    return objectFieldParts(direct.field, ['name', 'supplier_name', 'company_name', 'legal_name']);
  }

  if (isListField(direct.field)) {
    const first = direct.field.items?.[0];
    if (isObjectField(first)) {
      const childIndex = indexFields(first.fields);
      return fieldParts(fieldByAliases(childIndex, ['name', 'supplier_name', 'company_name']));
    }
    return fieldParts({ field: first });
  }

  return fieldParts(direct);
}

function collectRegistrationNumbers(index) {
  const values = [];
  const direct = fieldByAliases(index, FIELD_ALIASES.supplierRegistrations);

  function collect(field) {
    if (!field) return;
    if (isSimpleField(field)) {
      const text = toText(field.value);
      if (text) values.push(text);
      return;
    }
    if (isListField(field)) {
      field.items.forEach(collect);
      return;
    }
    if (isObjectField(field)) {
      for (const [key, child] of Object.entries(field.fields)) {
        if (/registration|number/i.test(key)) collect(child);
      }
    }
  }

  if (direct) collect(direct.field);

  // Models sometimes name the field after the supplier rather than using one
  // of the common registration aliases.
  for (const entry of index) {
    if (entry.depth <= 1 && /registration/i.test(entry.normalizedKey)) {
      collect(entry.field);
    }
  }

  return [...new Set(values)];
}

function findTaxCodeForRate(rate, taxCodes) {
  const percent = parsePercent(rate);
  if (percent === null) return null;
  const candidates = percent <= 1 ? [percent * 100, percent] : [percent, percent / 100];

  for (const code of taxCodes) {
    const codePercent = code.rate * 100;
    if (candidates.some((candidate) => Math.abs(candidate - codePercent) < 0.01)) {
      return code.tax_code;
    }
  }
  return null;
}

function resolveTaxCode(taxCodeValue, taxRateValue, taxCodes) {
  const codeText = toText(taxCodeValue).trim();
  const directCode = taxCodes.find(
    (code) => code.tax_code.toLowerCase() === codeText.toLowerCase(),
  );
  if (directCode) return directCode.tax_code;

  const rate = taxRateValue ?? (codeText ? parsePercent(codeText) : null);
  return findTaxCodeForRate(rate, taxCodes);
}

function listItemsFromLineField(lineField) {
  if (!lineField) return null;
  if (isListField(lineField)) return lineField.items;
  if (isObjectField(lineField)) {
    const childList = Object.values(lineField.fields).find(isListField);
    if (childList) return childList.items;
  }
  return null;
}

function normalizeLine(rawItem, index, { taxCodes, defaultTaxRate, confidenceThreshold }) {
  const warnings = [];
  const fields = isObjectField(rawItem) ? rawItem.fields : {};
  const lineIndex = indexFields(fields);
  const confidenceByField = {};

  function read(aliases) {
    const entry = fieldByAliases(lineIndex, aliases);
    const parts = fieldParts(entry);
    if (entry && parts.confidence !== null) {
      confidenceByField[entry.normalizedKey] = parts.confidence;
    }
    return parts;
  }

  let description = toText(read(LINE_ALIASES.description).value);
  if (!description && isSimpleField(rawItem)) {
    description = toText(rawItem.value);
  }
  if (!description) {
    description = `Item ${index + 1}`;
    warnings.push('Description was missing and needs review.');
  }

  const rawQuantity = toNumberOrNull(read(LINE_ALIASES.quantity).value);
  const quantity = rawQuantity === null ? null : Math.round(rawQuantity);
  if (rawQuantity !== null && !Number.isInteger(rawQuantity)) {
    warnings.push('Quantity was rounded to a whole number.');
  }

  const unitValue = read(LINE_ALIASES.unit).value;
  let unit = isSimpleField(unitValue) ? toText(unitValue.value) : toText(unitValue);
  if (!unit) {
    unit = 'pcs';
    warnings.push('Unit was missing; "pcs" was filled in.');
  }

  const rawUnitPrice = toNumberOrNull(read(LINE_ALIASES.unitPrice).value);
  const unitPrice = rawUnitPrice === null ? null : Math.round(rawUnitPrice);
  if (rawUnitPrice !== null && !Number.isInteger(rawUnitPrice)) {
    warnings.push('Unit price was rounded to a whole yen amount.');
  }

  const rawAmount = toNumberOrNull(read(LINE_ALIASES.amount).value);
  const amount = Math.round(rawAmount ?? 0);
  if (rawAmount === null) warnings.push('Line amount was missing and is set to 0.');

  const taxCodeField = read(LINE_ALIASES.taxCode);
  const taxRateField = read(LINE_ALIASES.taxRate);
  let taxCode = resolveTaxCode(
    taxCodeField.value,
    taxRateField.value ?? defaultTaxRate,
    taxCodes,
  );
  if (!taxCode) {
    taxCode = taxCodes[0]?.tax_code ?? DEFAULT_TAX_CODES[0].tax_code;
    warnings.push('Tax rate could not be matched; verify the tax code.');
  }

  const fieldScores = Object.values(confidenceByField);
  const itemScore = toConfidence(rawItem?.confidence);
  const confidence =
    itemScore ?? (fieldScores.length > 0 ? Math.min(...fieldScores) : null);

  return {
    description,
    quantity,
    unit,
    unit_price: unitPrice,
    amount,
    tax_code: taxCode,
    confidence,
    confidence_label: toConfidenceLabel(rawItem?.confidence),
    confidence_by_field: confidenceByField,
    warnings,
    needs_attention: warnings.length > 0 || (confidence !== null && confidence < confidenceThreshold),
  };
}

export function matchPartner({ supplierName, registrationNumbers, partners }) {
  if (!Array.isArray(partners) || partners.length === 0) return null;

  const registrations = new Set(
    (registrationNumbers ?? [])
      .map((item) => toText(item).replace(/\s/g, '').toUpperCase())
      .filter(Boolean),
  );
  const supplier = normalizeFieldName(supplierName);
  let best = null;

  for (const partner of partners) {
    if (!partner || typeof partner.partner_code !== 'string') continue;

    const registration = toText(partner.registration_no).replace(/\s/g, '').toUpperCase();
    if (registration && registrations.has(registration)) return partner;
    if (!supplier) continue;

    const names = [partner.name, ...(Array.isArray(partner.aliases) ? partner.aliases : [])]
      .map(normalizeFieldName)
      .filter(Boolean);

    for (const name of names) {
      let score = 0;
      if (name === supplier) score = 100;
      else if (supplier.length >= 3 && name.length >= 3) {
        if (supplier.includes(name) || name.includes(supplier)) {
          score = 50 + Math.min(name.length, supplier.length);
        }
      }
      if (score > 0 && (!best || score > best.score)) best = { partner, score };
    }
  }

  return best?.partner ?? null;
}

/**
 * Convert Mindee v2 Extraction result fields into the editable accounting
 * draft. Field names are looked up by common aliases because custom model
 * schemas vary.
 */
export function normalizeInvoice(fields, options = {}) {
  const rawFields = isObject(fields) ? fields : {};
  const taxCodes = normalizeTaxCodes(options.taxCodes);
  const confidenceThreshold = Number.isFinite(options.confidenceThreshold)
    ? options.confidenceThreshold
    : 0.85;
  const warnings = [];
  const headerConfidences = {};
  const index = indexFields(rawFields);

  if (index.length === 0) {
    warnings.push('Mindee returned no extracted fields.');
  }

  function readHeader(aliases, outputKey) {
    const entry = fieldByAliases(index, aliases);
    const parts = fieldParts(entry);
    if (parts.confidence !== null) headerConfidences[outputKey] = parts.confidence;
    return parts;
  }

  const invoiceNumber = toText(readHeader(FIELD_ALIASES.invoiceNumber, 'invoice_number').value);
  if (!invoiceNumber) warnings.push('Invoice number was not found.');

  const issueDate = normalizeDateValue(
    readHeader(FIELD_ALIASES.issueDate, 'date').value,
  );
  if (!issueDate) warnings.push('Issue date was not found or is not a valid date.');

  const dueDate = normalizeDateValue(readHeader(FIELD_ALIASES.dueDate, 'due_date').value);
  if (!dueDate) warnings.push('Due date was not found.');

  const supplier = readSupplierName(index);
  const supplierName = toText(supplier.value);
  if (supplier.confidence !== null) headerConfidences.supplier_name = supplier.confidence;
  if (!supplierName) warnings.push('Supplier name was not found.');

  const currency = toText(readHeader(FIELD_ALIASES.currency, 'currency').value);
  if (currency && currency.toUpperCase() !== 'JPY') {
    warnings.push(`Mindee returned ${currency.toUpperCase()}; this intake submits JPY invoices only.`);
  }

  readHeader(FIELD_ALIASES.totalAmount, 'total_amount');
  readHeader(FIELD_ALIASES.subtotal, 'subtotal');
  readHeader(FIELD_ALIASES.taxAmount, 'tax_amount');

  const lineEntry = fieldByAliases(index, FIELD_ALIASES.lineItems);
  const lineItems = listItemsFromLineField(lineEntry?.field);

  let rawLines = lineItems;
  if (!rawLines) {
    // Fall back to a line-name list nested in an object or a line-like list.
    const fallback = index.find(
      (entry) =>
        isListField(entry.field) &&
        /(line|item)/i.test(entry.normalizedKey) &&
        !/(tax|discount)/i.test(entry.normalizedKey),
    );
    rawLines = fallback ? fallback.field.items : [];
  }

  const topTaxRate = readHeader(FIELD_ALIASES.taxRate, 'tax_rate').value;
  const commonTaxRate = parsePercent(topTaxRate);
  if (rawLines.length === 0) warnings.push('No line items were found.');

  const lines = rawLines.map((line, index) =>
    normalizeLine(line, index, {
      taxCodes,
      defaultTaxRate: commonTaxRate,
      confidenceThreshold,
    }),
  );

  if (lines.length === 0) {
    lines.push({
      description: 'Item 1',
      quantity: null,
      unit: 'pcs',
      unit_price: null,
      amount: 0,
      tax_code: taxCodes[0]?.tax_code ?? 'T10',
      confidence: null,
      confidence_label: null,
      confidence_by_field: {},
      warnings: ['Add at least one line item.'],
      needs_attention: true,
    });
  }

  const registrations = collectRegistrationNumbers(index);
  const extractedPartnerCode = toText(
    readHeader(FIELD_ALIASES.partnerCode, 'partner_code').value,
  ).trim();
  const matchedPartner = extractedPartnerCode
    ? options.partners?.find(
        (partner) => partner.partner_code.toLowerCase() === extractedPartnerCode.toLowerCase(),
      ) ?? null
    : matchPartner({ supplierName, registrationNumbers: registrations, partners: options.partners });

  if (extractedPartnerCode && !matchedPartner && options.partners?.length > 0) {
    warnings.push('The extracted partner code was not found in the partner directory.');
  }

  const headerScores = Object.values(headerConfidences);
  const lineScores = lines.map((line) => line.confidence).filter((score) => score !== null);
  const allScores = [...headerScores, ...lineScores];
  const confidence =
    allScores.length > 0 ? allScores.reduce((sum, score) => sum + score, 0) / allScores.length : null;

  const needsAttention =
    warnings.length > 0 ||
    lines.some((line) => line.needs_attention) ||
    (confidence !== null && confidence < confidenceThreshold) ||
    !matchedPartner;

  return {
    invoice_number: invoiceNumber,
    supplier_name: supplierName,
    issue_date: issueDate,
    due_date: dueDate,
    currency: 'JPY',
    partner_code: matchedPartner?.partner_code ?? extractedPartnerCode,
    partner_name: matchedPartner?.name ?? '',
    lines,
    confidence,
    field_confidence: headerConfidences,
    warnings,
    needs_attention: needsAttention,
  };
}
