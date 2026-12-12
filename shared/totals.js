export const DEFAULT_TAX_CODES = [
  { tax_code: 'T10', rate: 0.1, label: 'Consumption tax 10%' },
  { tax_code: 'T08', rate: 0.08, label: 'Consumption tax 8%' },
];

/**
 * Normalize tax-code metadata returned by the accounting API (or fill in the
 * known defaults). Invalid entries are ignored.
 */
export function normalizeTaxCodes(input, { fallbackToDefaults = true } = {}) {
  const hasInput = Array.isArray(input) && input.length > 0;
  if (!hasInput && !fallbackToDefaults) return [];
  const source = hasInput ? input : DEFAULT_TAX_CODES;
  const seen = new Set();
  const result = [];

  for (const entry of source) {
    if (!entry || typeof entry !== 'object') continue;
    const code = typeof entry.tax_code === 'string' ? entry.tax_code.trim() : '';
    let rate = Number(entry.rate);
    if (!code || !Number.isFinite(rate) || rate < 0) continue;
    // The accounting API documents rates as decimals, but tolerate percentages.
    if (rate > 1) rate /= 100;
    if (rate > 1 || seen.has(code)) continue;
    seen.add(code);
    result.push({
      tax_code: code,
      rate,
      label:
        typeof entry.label === 'string' && entry.label.trim()
          ? entry.label.trim()
          : `${code} (${(rate * 100).toFixed(2).replace(/\.?0+$/, '')}%)`,
    });
  }

  if (result.length > 0) return result;
  return fallbackToDefaults ? DEFAULT_TAX_CODES.map((entry) => ({ ...entry })) : [];
}

export function taxRateMap(taxCodes) {
  return new Map(normalizeTaxCodes(taxCodes).map((entry) => [entry.tax_code, entry.rate]));
}

/**
 * Mirrors the accounting API's integer-JPY tax rules: subtotal is the sum of
 * line amounts and tax is floored per tax code.
 */
export function calculateTotals(lines, taxCodes) {
  const rates = taxRateMap(taxCodes);
  const safeLines = Array.isArray(lines) ? lines : [];
  const subtotalByCode = new Map();
  let subtotal = 0;

  for (const line of safeLines) {
    const amount = Number(line?.amount);
    if (!Number.isFinite(amount)) continue;
    const rounded = Math.round(amount);
    subtotal += rounded;
    const code = typeof line?.tax_code === 'string' ? line.tax_code : '';
    subtotalByCode.set(code, (subtotalByCode.get(code) ?? 0) + rounded);
  }

  const taxByCode = {};
  let taxAmount = 0;
  for (const [code, codeSubtotal] of subtotalByCode) {
    const rate = rates.get(code);
    if (rate === undefined) continue;
    // Match the accounting API exactly (Python's math.floor on IEEE doubles).
    const tax = Math.floor(codeSubtotal * rate);
    taxByCode[code] = tax;
    taxAmount += tax;
  }

  return {
    subtotal,
    tax_amount: taxAmount,
    total_amount: subtotal + taxAmount,
    tax_by_code: taxByCode,
    unknown_tax_codes: [...subtotalByCode.keys()].filter((code) => !rates.has(code)),
  };
}
