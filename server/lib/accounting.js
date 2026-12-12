import { DEFAULT_TAX_CODES, normalizeTaxCodes } from '../../shared/totals.js';

function endpoint(baseUrl, path) {
  return `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

function cleanPartnerList(value) {
  const source = value?.data?.partners ?? value?.partners ?? value;
  if (!Array.isArray(source)) return [];
  return source
    .filter((partner) => partner && typeof partner.partner_code === 'string' && partner.partner_code)
    .map((partner) => ({
      partner_code: partner.partner_code,
      name: typeof partner.name === 'string' ? partner.name : '',
      aliases: Array.isArray(partner.aliases)
        ? partner.aliases.filter((alias) => typeof alias === 'string')
        : [],
      registration_no: typeof partner.registration_no === 'string' ? partner.registration_no : '',
    }));
}

function cleanTaxCodeList(value) {
  const source = value?.data?.tax_codes ?? value?.tax_codes ?? value;
  if (!Array.isArray(source) || source.length === 0) return null;
  const normalized = normalizeTaxCodes(source, { fallbackToDefaults: false });
  return normalized.length > 0 ? normalized : null;
}

function parseJsonText(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function apiError(body) {
  const error = body?.error;
  if (error && typeof error === 'object') {
    return {
      code: typeof error.code === 'string' ? error.code : null,
      message: typeof error.message === 'string' ? error.message : null,
      details: error.details ?? null,
    };
  }
  return { code: null, message: null, details: null };
}

export function createAccountingGateway(config, fetchImpl = fetch) {
  const { apiKey, baseUrl } = config.accounting;
  const metadataTimeoutMs = config.metadataTimeoutMs;
  const invoiceTimeoutMs = config.accountingTimeoutMs;

  let metadataCache = null;

  function isConfigured() {
    return Boolean(apiKey);
  }

  async function fetchJson(path, timeoutMs) {
    const response = await fetchImpl(endpoint(baseUrl, path), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'X-API-KEY': apiKey,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    return { response, body: parseJsonText(text) };
  }

  async function loadMetadata() {
    if (!isConfigured()) {
      return {
        partners: [],
        taxCodes: DEFAULT_TAX_CODES.map((entry) => ({ ...entry })),
        available: false,
        partnerDirectoryAvailable: false,
        taxCodesFromApi: false,
        errors: ['ACCOUNTING_API_KEY is not configured.'],
      };
    }

    const [partnersResult, taxCodesResult] = await Promise.allSettled([
      fetchJson('partners', metadataTimeoutMs),
      fetchJson('tax-codes', metadataTimeoutMs),
    ]);

    const errors = [];
    let partners = [];
    let partnerDirectoryAvailable = false;
    let taxCodes = null;
    let taxCodesFromApi = false;

    if (partnersResult.status === 'fulfilled' && partnersResult.value.response.ok) {
      partners = cleanPartnerList(partnersResult.value.body);
      partnerDirectoryAvailable = true;
    } else {
      errors.push(
        partnersResult.status === 'rejected'
          ? `Partner directory unavailable: ${partnersResult.reason.message}`
          : `Partner directory returned HTTP ${partnersResult.value.response.status}.`,
      );
    }

    if (taxCodesResult.status === 'fulfilled' && taxCodesResult.value.response.ok) {
      taxCodes = cleanTaxCodeList(taxCodesResult.value.body);
      if (taxCodes) taxCodesFromApi = true;
      else errors.push('Tax code response was not in the expected format.');
    } else {
      errors.push(
        taxCodesResult.status === 'rejected'
          ? `Tax code directory unavailable: ${taxCodesResult.reason.message}`
          : `Tax code directory returned HTTP ${taxCodesResult.value.response.status}.`,
      );
    }

    return {
      partners,
      taxCodes: taxCodes ?? DEFAULT_TAX_CODES.map((entry) => ({ ...entry })),
      available: partnerDirectoryAvailable || Boolean(taxCodes),
      partnerDirectoryAvailable,
      taxCodesFromApi,
      errors,
    };
  }

  async function getMetadata({ force = false } = {}) {
    if (
      !force &&
      metadataCache &&
      Date.now() - metadataCache.loadedAt < (metadataCache.available ? 5 * 60_000 : 15_000)
    ) {
      return metadataCache.value;
    }

    let value;
    try {
      value = await loadMetadata();
    } catch (error) {
      value = {
        partners: [],
        taxCodes: DEFAULT_TAX_CODES.map((entry) => ({ ...entry })),
        available: false,
        partnerDirectoryAvailable: false,
        taxCodesFromApi: false,
        errors: [error.message],
      };
    }

    metadataCache = { value, loadedAt: Date.now(), available: value.available };
    return value;
  }

  async function submitInvoice(payload) {
    if (!isConfigured()) {
      return {
        success: false,
        status: null,
        accountingId: null,
        errorCode: 'ACCOUNTING_NOT_CONFIGURED',
        errorMessage: 'ACCOUNTING_API_KEY is not configured.',
        errorDetails: null,
      };
    }

    let response;
    let text;
    try {
      response = await fetchImpl(endpoint(baseUrl, 'invoices'), {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-API-KEY': apiKey,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(invoiceTimeoutMs),
      });
      text = await response.text();
    } catch (error) {
      const timedOut = error.name === 'TimeoutError' || error.name === 'AbortError';
      return {
        success: false,
        status: null,
        accountingId: null,
        errorCode: timedOut ? 'ACCOUNTING_TIMEOUT' : 'ACCOUNTING_NETWORK_ERROR',
        errorMessage: timedOut
          ? `The accounting API did not respond within ${Math.round(invoiceTimeoutMs / 1_000)} seconds.`
          : `Could not reach the accounting API: ${error.message}`,
        errorDetails: error.cause?.code ?? null,
      };
    }

    const body = parseJsonText(text);
    const error = apiError(body);
    const httpSuccess = response.status >= 200 && response.status < 300;
    const applicationSuccess = body?.success !== false;
    const success = httpSuccess && applicationSuccess;

    return {
      success,
      status: response.status,
      accountingId: body?.data?.accounting_id ?? null,
      errorCode: success
        ? null
        : error.code || body?.code || `HTTP_${response.status}`,
      errorMessage: success
        ? null
        : error.message ||
          body?.message ||
          (typeof text === 'string' && text.trim() ? text.trim().slice(0, 300) : `HTTP ${response.status}`),
      errorDetails: success ? null : error.details,
    };
  }

  return {
    isConfigured,
    getMetadata,
    submitInvoice,
    baseUrl,
  };
}
