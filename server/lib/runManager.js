import crypto from 'node:crypto';
import { AppError } from './appError.js';
import { mapWithConcurrency } from './concurrency.js';
import { buildInvoicePayload } from './invoicePayload.js';
import { normalizeInvoice } from './normalizeInvoice.js';
import { createRunLogger } from './runLogger.js';

function errorDetails(error) {
  return {
    code: error?.code || 'INTERNAL_ERROR',
    message: error?.message || 'Something went wrong.',
    ...(error?.details ? { details: error.details } : {}),
  };
}

function summarizeInvoice(invoice) {
  if (!invoice) return null;
  return {
    invoiceNumber: invoice.invoice_number || null,
    supplierName: invoice.supplier_name || null,
    partnerCode: invoice.partner_code || null,
    confidence: invoice.confidence,
    needsAttention: invoice.needs_attention,
    lineCount: invoice.lines.length,
  };
}

export class RunManager {
  constructor({ config, mindeeClient, accountingGateway, loggerFactory = createRunLogger }) {
    this.config = config;
    this.mindeeClient = mindeeClient;
    this.accounting = accountingGateway;
    this.loggerFactory = loggerFactory;
    this.runs = new Map();
  }

  async createRun(files) {
    const id = crypto.randomUUID();
    const startedAt = new Date();
    const logger = await this.loggerFactory({
      logsDir: this.config.logsDir,
      rootDir: this.config.rootDir,
      runId: id,
      startedAt,
    });

    const run = {
      id,
      startedAt,
      finishedAt: null,
      status: 'processing',
      logger,
      documents: files.map((file) => ({
        id: crypto.randomUUID(),
        fileName: file.fileName,
        relativePath: file.relativePath,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        buffer: file.buffer,
        status: 'queued',
        error: null,
        invoice: null,
        pageCount: null,
      })),
      taxCodes: [],
      taxCodesFromApi: false,
      partners: [],
      metadataWarnings: [],
      submitting: false,
      submittedAt: null,
      lastSubmission: null,
    };

    this.runs.set(id, run);
    this.pruneRuns();

    await logger.info('run.created', {
      files: run.documents.map((document) => ({
        fileName: document.fileName,
        relativePath: document.relativePath,
        sizeBytes: document.sizeBytes,
      })),
    });

    // Processing continues in the background; the client polls the run.
    void this.processRun(run).catch(async (error) => {
      await logger.error('run.crashed', errorDetails(error));
      run.status = 'ready';
      run.finishedAt = new Date().toISOString();
      for (const document of run.documents) {
        if (document.status !== 'completed' && document.status !== 'failed') {
          document.status = 'failed';
          document.error = errorDetails(error);
          document.buffer = null;
        }
      }
    });

    return this.publicRun(run);
  }

  pruneRuns() {
    const maxRuns = 60;
    if (this.runs.size <= maxRuns) return;
    for (const [id, run] of this.runs) {
      if (this.runs.size <= maxRuns) break;
      if (run.submitting || run.status === 'processing') continue;
      this.runs.delete(id);
    }
  }

  async processRun(run) {
    let metadata;
    try {
      metadata = await this.accounting.getMetadata();
    } catch (error) {
      metadata = {
        partners: [],
        taxCodes: [],
        available: false,
        partnerDirectoryAvailable: false,
        errors: [error.message],
      };
    }

    run.taxCodes = metadata.taxCodes;
    run.taxCodesFromApi = Boolean(metadata.taxCodesFromApi);
    run.partners = metadata.partners;
    run.metadataWarnings = metadata.errors;
    await run.logger.info('accounting.metadata', {
      partners: metadata.partners.length,
      taxCodes: metadata.taxCodes.map((entry) => entry.tax_code),
      partnerDirectoryAvailable: metadata.partnerDirectoryAvailable,
      taxCodesFromApi: Boolean(metadata.taxCodesFromApi),
      warnings: metadata.errors,
    });

    const results = await mapWithConcurrency(
      run.documents,
      this.config.maxConcurrentExtractions,
      async (document) => {
        document.status = 'processing';
        await run.logger.info('extraction.started', {
          documentId: document.id,
          fileName: document.fileName,
        });

        try {
          const result = await this.mindeeClient.extractInvoice({
            buffer: document.buffer,
            fileName: document.fileName,
            mimeType: document.mimeType,
            onQueued: async (job) => {
              await run.logger.info('extraction.enqueued', {
                documentId: document.id,
                fileName: document.fileName,
                jobId: job.jobId,
                status: job.status,
              });
            },
          });

          document.invoice = normalizeInvoice(result.fields, {
            fileName: document.fileName,
            partners: metadata.partners,
            taxCodes: metadata.taxCodes,
            confidenceThreshold: this.config.confidenceThreshold,
          });
          document.pageCount = result.pageCount;
          document.status = 'completed';

          await run.logger.info('extraction.completed', {
            documentId: document.id,
            fileName: document.fileName,
            jobId: result.jobId,
            inferenceId: result.inferenceId,
            modelId: result.modelId,
            pages: result.pageCount,
            fields: Object.keys(result.fields ?? {}),
            invoice: summarizeInvoice(document.invoice),
          });
        } catch (error) {
          document.status = 'failed';
          document.error = errorDetails(error);
          await run.logger.error('extraction.failed', {
            documentId: document.id,
            fileName: document.fileName,
            ...document.error,
          });
        } finally {
          document.buffer = null;
        }
      },
    );

    // mapWithConcurrency always settles; this is a defensive fallback.
    results.forEach((result, index) => {
      if (result.status === 'rejected' && run.documents[index]) {
        const document = run.documents[index];
        document.status = 'failed';
        document.error = errorDetails(result.reason);
        document.buffer = null;
      }
    });

    run.status = 'ready';
    run.finishedAt = new Date().toISOString();
    await run.logger.info('run.ready', {
      completed: run.documents.filter((document) => document.status === 'completed').length,
      failed: run.documents.filter((document) => document.status === 'failed').length,
    });
    await run.logger.flush();
  }

  getRun(runId) {
    const run = this.runs.get(runId);
    if (!run) throw new AppError(404, 'This intake run could not be found.', { code: 'RUN_NOT_FOUND' });
    return run;
  }

  publicRun(run) {
    const completed = run.documents.filter((document) => document.status === 'completed').length;
    const failed = run.documents.filter((document) => document.status === 'failed').length;
    return {
      id: run.id,
      status: run.status,
      createdAt: run.startedAt.toISOString(),
      finishedAt: run.finishedAt,
      logFile: run.logger.relativePath,
      confidenceThreshold: this.config.confidenceThreshold,
      taxCodes: run.taxCodes,
      taxCodesFromApi: run.taxCodesFromApi,
      partners: run.partners,
      metadataWarnings: run.metadataWarnings,
      counts: {
        total: run.documents.length,
        completed,
        failed,
        queued: run.documents.filter(
          (document) => document.status === 'queued' || document.status === 'processing',
        ).length,
      },
      documents: run.documents.map((document) => ({
        id: document.id,
        fileName: document.fileName,
        relativePath: document.relativePath,
        mimeType: document.mimeType,
        sizeBytes: document.sizeBytes,
        status: document.status,
        pageCount: document.pageCount,
        error: document.error,
        invoice: document.invoice,
      })),
    };
  }

  getPublicRun(runId) {
    return this.publicRun(this.getRun(runId));
  }

  getAccountingPayloads(runId) {
    const run = this.getRun(runId);

    if (run.status === 'processing') {
      throw new AppError(409, 'This batch is still being processed.', {
        code: 'RUN_NOT_READY',
      });
    }

    const invoices = run.documents
      .filter((document) => document.status === 'completed')
      .map((document) => {
        const validation = buildInvoicePayload(document.invoice, run.taxCodes);
        return {
          documentId: document.id,
          fileName: document.fileName,
          payload: validation.payload,
          errors: validation.errors,
        };
      });

    const skipped = run.documents
      .filter((document) => document.status !== 'completed')
      .map((document) => ({
        documentId: document.id,
        fileName: document.fileName,
        status: document.status,
        error: document.error,
      }));

    return { runId: run.id, invoices, skipped };
  }

  async submitRun(runId, selections) {
    const run = this.getRun(runId);

    if (run.status === 'processing') {
      throw new AppError(409, 'This batch is still being processed.', {
        code: 'RUN_NOT_READY',
      });
    }
    if (run.status === 'submitting' || run.submitting) {
      throw new AppError(409, 'This batch is already being submitted.', {
        code: 'SUBMISSION_IN_PROGRESS',
      });
    }
    if (run.status === 'submitted') {
      throw new AppError(409, 'This batch has already been submitted.', {
        code: 'ALREADY_SUBMITTED',
      });
    }
    if (!Array.isArray(selections) || selections.length === 0) {
      throw new AppError(400, 'Select at least one invoice to submit.', {
        code: 'NO_INVOICES_SELECTED',
      });
    }

    const seen = new Set();
    const selected = [];
    for (const selection of selections) {
      if (!selection || typeof selection.documentId !== 'string') {
        throw new AppError(400, 'Each selected invoice needs a documentId.', {
          code: 'INVALID_SELECTION',
        });
      }
      if (seen.has(selection.documentId)) continue;
      seen.add(selection.documentId);
      const document = run.documents.find((candidate) => candidate.id === selection.documentId);
      if (!document) {
        throw new AppError(400, 'A selected invoice does not belong to this run.', {
          code: 'INVALID_SELECTION',
        });
      }
      if (document.status !== 'completed') {
        throw new AppError(400, `"${document.fileName}" was not extracted successfully.`, {
          code: 'INVOICE_NOT_READY',
        });
      }
      selected.push({ document, data: selection.data });
    }

    run.submitting = true;
    run.status = 'submitting';
    await run.logger.info('submission.started', {
      count: selected.length,
      files: selected.map(({ document }) => document.fileName),
    });

    try {
      const settlements = await mapWithConcurrency(
        selected,
        this.config.maxConcurrentSubmissions,
        async ({ document, data }) => {
          const validation = buildInvoicePayload(data, run.taxCodes);
          if (validation.errors.length > 0) {
            const result = {
              documentId: document.id,
              fileName: document.fileName,
              invoiceNumber: data?.invoice_number || document.invoice?.invoice_number || null,
              success: false,
              status: null,
              accountingId: null,
              errorCode: 'VALIDATION_ERROR',
              errorMessage: validation.errors.join(' '),
            };
            await run.logger.error('submission.validation_failed', {
              documentId: document.id,
              fileName: document.fileName,
              errors: validation.errors,
            });
            return result;
          }

          await run.logger.info('submission.sending', {
            documentId: document.id,
            fileName: document.fileName,
            partnerCode: validation.payload.partner_code,
            invoiceNumber: validation.payload.invoice_number,
            subtotal: validation.payload.subtotal,
            taxAmount: validation.payload.tax_amount,
            totalAmount: validation.payload.total_amount,
          });

          const response = await this.accounting.submitInvoice(validation.payload);
          const result = {
            documentId: document.id,
            fileName: document.fileName,
            invoiceNumber: validation.payload.invoice_number,
            success: response.success,
            status: response.status,
            accountingId: response.accountingId,
            errorCode: response.errorCode,
            errorMessage: response.errorMessage,
          };

          if (response.success) {
            await run.logger.info('submission.posted', {
              documentId: document.id,
              fileName: document.fileName,
              invoiceNumber: validation.payload.invoice_number,
              httpStatus: response.status,
              accountingId: response.accountingId,
            });
          } else {
            await run.logger.error('submission.failed', {
              documentId: document.id,
              fileName: document.fileName,
              invoiceNumber: validation.payload.invoice_number,
              httpStatus: response.status,
              errorCode: response.errorCode,
              errorMessage: response.errorMessage,
              errorDetails: response.errorDetails,
            });
          }

          return result;
        },
      );

      const results = settlements.map((settlement, index) => {
        if (settlement.status === 'fulfilled') return settlement.value;
        const document = selected[index].document;
        return {
          documentId: document.id,
          fileName: document.fileName,
          invoiceNumber: document.invoice?.invoice_number || null,
          success: false,
          status: null,
          accountingId: null,
          errorCode: 'SUBMISSION_ERROR',
          errorMessage: settlement.reason?.message || 'An unexpected submission error occurred.',
        };
      });

      const successful = results.filter((result) => result.success).length;
      const failed = results.length - successful;
      run.submittedAt = new Date().toISOString();
      run.lastSubmission = results;
      await run.logger.info('submission.completed', {
        total: results.length,
        successful,
        failed,
        logFile: run.logger.relativePath,
      });
      await run.logger.flush();

      return {
        runId: run.id,
        logFile: run.logger.relativePath,
        summary: { total: results.length, successful, failed },
        results,
      };
    } finally {
      run.submitting = false;
      run.status = 'submitted';
    }
  }
}
