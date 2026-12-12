export class ApiError extends Error {
  constructor(message, { status = null, code = 'REQUEST_FAILED', details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(path, options = {}) {
  const { timeoutMs, headers, ...rest } = options;
  let response;
  try {
    response = await fetch(path, {
      ...rest,
      headers,
      signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined,
    });
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      throw new ApiError('The server took too long to respond. Please try again.', {
        code: 'REQUEST_TIMEOUT',
      });
    }
    throw new ApiError('Could not reach the server. Check that it is running.', {
      code: 'NETWORK_ERROR',
    });
  }

  const text = await response.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }

  if (!response.ok) {
    throw new ApiError(
      body?.error?.message || `The server returned HTTP ${response.status}.`,
      {
        status: response.status,
        code: body?.error?.code || `HTTP_${response.status}`,
        details: body?.error?.details ?? null,
      },
    );
  }

  if (!body) {
    throw new ApiError('The server returned an unexpected response.', {
      status: response.status,
      code: 'INVALID_RESPONSE',
    });
  }

  return body;
}

export function getBootstrap() {
  return request('/api/bootstrap', { timeoutMs: 15_000 });
}

export function uploadBatch(formData) {
  return request('/api/intake', {
    method: 'POST',
    body: formData,
    timeoutMs: 5 * 60_000,
  });
}

export function getRun(runId) {
  return request(`/api/runs/${encodeURIComponent(runId)}`, { timeoutMs: 10_000 });
}

export function submitInvoices(runId, invoices) {
  return request(`/api/runs/${encodeURIComponent(runId)}/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ invoices }),
  });
}
