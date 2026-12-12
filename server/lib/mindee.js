import { BufferInput, Client, product } from 'mindee';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class MindeeError extends Error {
  constructor(message, { code = 'MINDEE_ERROR', status = null, details = null } = {}) {
    super(message);
    this.name = 'MindeeError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

function sdkErrorDetails(error) {
  return {
    ...(error?.status !== undefined ? { status: error.status } : {}),
    ...(error?.title ? { title: error.title } : {}),
    ...(error?.detail ? { detail: error.detail } : {}),
    ...(Array.isArray(error?.errors) && error.errors.length > 0
      ? { errors: error.errors }
      : {}),
  };
}

function normalizeSdkError(error, { jobId = null, fallbackCode = 'MINDEE_ERROR' } = {}) {
  if (error instanceof MindeeError) return error;

  const status = typeof error?.status === 'number' ? error.status : null;
  const code = typeof error?.code === 'string' && error.code ? error.code : fallbackCode;
  const details = sdkErrorDetails(error);
  return new MindeeError(error?.message || 'The Mindee request failed.', {
    code,
    status,
    details: {
      ...details,
      ...(jobId ? { jobId } : {}),
    },
  });
}

function isTransientStatus(status) {
  return status === 429 || (typeof status === 'number' && status >= 500);
}

function withRedirectDisabled(pollingUrl) {
  const url = new URL(pollingUrl);
  if (url.protocol !== 'https:') {
    throw new MindeeError('Mindee returned a non-HTTPS polling URL.', {
      code: 'MINDEE_UNSAFE_URL',
    });
  }
  url.searchParams.set('redirect', 'false');
  return url.href;
}

function assertSafeResultUrl(resultUrl, pollingUrl) {
  let url;
  let polling;
  try {
    url = new URL(resultUrl);
    polling = new URL(pollingUrl);
  } catch {
    throw new MindeeError('Mindee returned an invalid result URL.', {
      code: 'MINDEE_INVALID_RESPONSE',
    });
  }

  if (url.protocol !== 'https:' || url.origin !== polling.origin) {
    throw new MindeeError('Mindee returned an unexpected result URL.', {
      code: 'MINDEE_UNSAFE_URL',
      details: { result_url: resultUrl },
    });
  }

  return url.href;
}

function describeJobFailure(job) {
  const error = job?.error;
  if (!error) {
    return {
      message: 'Mindee failed to process this document.',
      code: 'MINDEE_JOB_FAILED',
      status: null,
      details: null,
    };
  }

  if (typeof error === 'string') {
    return {
      message: error,
      code: 'MINDEE_JOB_FAILED',
      status: null,
      details: null,
    };
  }

  const message =
    [error.title, error.detail].filter(Boolean).join(': ') ||
    error.message ||
    'Mindee failed to process this document.';
  return {
    message,
    code: typeof error.code === 'string' && error.code ? error.code : 'MINDEE_JOB_FAILED',
    status: typeof error.status === 'number' ? error.status : null,
    details: {
      ...(error.title ? { title: error.title } : {}),
      ...(error.detail ? { detail: error.detail } : {}),
      ...(Array.isArray(error.errors) && error.errors.length > 0 ? { errors: error.errors } : {}),
    },
  };
}

/**
 * Mindee v2 Extraction client. Every file is enqueued as its own inference
 * against the configured custom model, then its job is polled to completion.
 */
export class MindeeExtractionClient {
  constructor(
    { apiKey, modelId, pollIntervalMs = 1_500, timeoutMs = 590_000 },
    sdkClient = null,
  ) {
    this.apiKey = apiKey;
    this.modelId = typeof modelId === 'string' ? modelId.trim() : '';
    this.pollIntervalMs = pollIntervalMs;
    this.timeoutMs = timeoutMs;
    this.sdkClient = sdkClient;
  }

  get isConfigured() {
    return Boolean(this.apiKey && this.modelId);
  }

  get client() {
    if (!this.apiKey) {
      throw new MindeeError('MINDEE_API_KEY is not configured.', {
        code: 'MINDEE_NOT_CONFIGURED',
      });
    }
    this.sdkClient ??= new Client({ apiKey: this.apiKey });
    return this.sdkClient;
  }

  async enqueue({ buffer, fileName }) {
    if (!this.apiKey) {
      throw new MindeeError('MINDEE_API_KEY is not configured.', {
        code: 'MINDEE_NOT_CONFIGURED',
      });
    }
    if (!this.modelId) {
      throw new MindeeError('MINDEE_MODEL_ID is not configured.', {
        code: 'MINDEE_MODEL_NOT_CONFIGURED',
      });
    }

    const input = new BufferInput({ buffer, filename: fileName });
    try {
      const response = await this.client.enqueue(product.Extraction, input, {
        modelId: this.modelId,
        alias: fileName,
        confidence: true,
      });
      const raw = response.getRawHttp();
      const jobId = response.job?.id ?? raw?.job?.id;
      if (!jobId) {
        throw new MindeeError('Mindee accepted the file but returned no job ID.', {
          code: 'MINDEE_INVALID_RESPONSE',
        });
      }
      return { jobId, status: raw?.job?.status ?? null, pollingUrl: raw?.job?.polling_url ?? null };
    } catch (error) {
      throw normalizeSdkError(error, { fallbackCode: 'MINDEE_ENQUEUE_FAILED' });
    }
  }

  async pollUntilProcessed(job) {
    if (!job.pollingUrl) {
      throw new MindeeError('Mindee returned a job without a polling URL.', {
        code: 'MINDEE_INVALID_RESPONSE',
        details: { jobId: job.jobId },
      });
    }

    const pollUrl = withRedirectDisabled(job.pollingUrl);
    const deadline = Date.now() + this.timeoutMs;

    while (Date.now() < deadline) {
      const wait = Math.min(this.pollIntervalMs, Math.max(0, deadline - Date.now()));
      if (wait > 0) await sleep(wait);

      let response;
      try {
        response = await this.client.getJobByUrl(pollUrl);
      } catch (error) {
        const normalized = normalizeSdkError(error, {
          jobId: job.jobId,
          fallbackCode: 'MINDEE_POLL_FAILED',
        });
        if (isTransientStatus(normalized.status) && Date.now() < deadline) continue;
        throw normalized;
      }

      const raw = response.getRawHttp();
      const currentJob = raw?.job ?? {};
      const status = currentJob.status;

      if (status === 'Processed') {
        if (!currentJob.result_url) {
          throw new MindeeError('Mindee finished the job but returned no result URL.', {
            code: 'MINDEE_INVALID_RESPONSE',
            details: { jobId: job.jobId },
          });
        }

        const resultUrl = assertSafeResultUrl(currentJob.result_url, pollUrl);
        try {
          const extraction = await this.client.getResultByUrl(product.Extraction, resultUrl);
          const resultRaw = extraction.getRawHttp();
          const fields = resultRaw?.inference?.result?.fields;
          if (!fields || typeof fields !== 'object' || Object.keys(fields).length === 0) {
            throw new MindeeError('Mindee returned an extraction with no fields.', {
              code: 'MINDEE_EMPTY_RESULT',
              details: { jobId: job.jobId },
            });
          }

          return {
            fields,
            jobId: job.jobId,
            inferenceId: resultRaw?.inference?.id ?? null,
            modelId: resultRaw?.inference?.model?.id ?? this.modelId,
            pageCount: Number(resultRaw?.inference?.file?.page_count) || null,
          };
        } catch (error) {
          throw normalizeSdkError(error, {
            jobId: job.jobId,
            fallbackCode: 'MINDEE_RESULT_FAILED',
          });
        }
      }

      if (status === 'Failed') {
        const failure = describeJobFailure(currentJob);
        throw new MindeeError(failure.message, {
          code: failure.code,
          status: failure.status,
          details: { ...failure.details, jobId: job.jobId },
        });
      }
    }

    throw new MindeeError('Mindee did not finish processing before the timeout.', {
      code: 'MINDEE_TIMEOUT',
      details: { jobId: job.jobId, timeout_ms: this.timeoutMs },
    });
  }

  async extractInvoice({ buffer, fileName, onQueued }) {
    if (!this.isConfigured) {
      throw new MindeeError(
        !this.apiKey
          ? 'MINDEE_API_KEY is not configured.'
          : 'MINDEE_MODEL_ID is not configured.',
        { code: !this.apiKey ? 'MINDEE_NOT_CONFIGURED' : 'MINDEE_MODEL_NOT_CONFIGURED' },
      );
    }

    const job = await this.enqueue({ buffer, fileName });
    try {
      await onQueued?.(job);
    } catch {
      // Logging must never make extraction fail.
    }
    return this.pollUntilProcessed(job);
  }
}

export function createMindeeClient(config) {
  return new MindeeExtractionClient({
    ...config.mindee,
    timeoutMs: config.extractionTimeoutMs,
  });
}
