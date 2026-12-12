import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { config as defaultConfig, publicBootstrapConfig } from './config.js';
import { AppError } from './lib/appError.js';
import { createAccountingGateway } from './lib/accounting.js';
import { createMindeeClient } from './lib/mindee.js';
import { RunManager } from './lib/runManager.js';

function sanitizeRelativePath(value, fallback) {
  const raw = typeof value === 'string' && value.trim() ? value : fallback;
  const segments = String(raw || '')
    .replace(/\\/g, '/')
    .split('/')
    .map((segment) => segment.trim())
    .filter((segment) => segment && segment !== '.' && segment !== '..');
  return segments.join('/').slice(0, 500) || String(fallback || 'file').slice(0, 500);
}

function parseMetadata(value) {
  if (typeof value !== 'string' || !value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function sendApiError(res, status, code, message, details = null) {
  return res.status(status).json({
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
  });
}

export function createApp({
  cfg = defaultConfig,
  mindeeClient = createMindeeClient(cfg),
  accountingGateway = createAccountingGateway(cfg),
  runManager = new RunManager({ config: cfg, mindeeClient, accountingGateway }),
} = {}) {
  const app = express();
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use(express.json({ limit: '4mb' }));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: cfg.maxFileSizeBytes,
      files: cfg.maxFiles,
    },
  });

  app.get('/api/bootstrap', async (req, res) => {
    const metadata = await accountingGateway.getMetadata();
    res.json({
      config: publicBootstrapConfig(cfg),
      partners: metadata.partners,
      taxCodes: metadata.taxCodes,
      accountingMetadata: {
        available: metadata.available,
        partnerDirectoryAvailable: metadata.partnerDirectoryAvailable,
        taxCodesFromApi: metadata.taxCodesFromApi,
        warnings: metadata.errors,
      },
    });
  });

  app.post(
    '/api/intake',
    (req, res, next) => {
      if (!mindeeClient.isConfigured) {
        return sendApiError(
          res,
          503,
          'MINDEE_NOT_CONFIGURED',
          'Mindee is not fully configured. Add MINDEE_API_KEY and MINDEE_MODEL_ID to .env and restart the server.',
        );
      }
      next();
    },
    upload.array('files', cfg.maxFiles),
    async (req, res) => {
      const files = Array.isArray(req.files) ? req.files : [];
      if (files.length === 0) {
        throw new AppError(400, 'No files were uploaded.', { code: 'NO_FILES' });
      }

      const metadata = parseMetadata(req.body?.metadata);
      const accepted = [];
      const skipped = [];
      let totalBytes = 0;

      for (let index = 0; index < files.length; index += 1) {
        const file = files[index];
        const fallbackName = file.originalname || `file-${index + 1}`;
        const relativePath = sanitizeRelativePath(metadata[index]?.path, fallbackName);
        const fileName = relativePath.split('/').pop() || fallbackName;
        const extension = path.extname(fileName).toLowerCase();

        if (!cfg.supportedExtensions.includes(extension)) {
          skipped.push({ fileName: relativePath, reason: 'Unsupported file type' });
          continue;
        }

        totalBytes += file.size;
        accepted.push({
          fileName,
          relativePath,
          mimeType: file.mimetype || 'application/octet-stream',
          sizeBytes: file.size,
          buffer: file.buffer,
        });
      }

      if (accepted.length === 0) {
        throw new AppError(400, 'None of the selected files are supported PDFs or images.', {
          code: 'NO_SUPPORTED_FILES',
          details: { skipped },
        });
      }
      if (totalBytes > cfg.maxTotalUploadBytes) {
        throw new AppError(
          413,
          `The batch is too large. The combined limit is ${Math.round(
            cfg.maxTotalUploadBytes / (1024 * 1024),
          )} MB.`,
          { code: 'UPLOAD_TOO_LARGE' },
        );
      }

      const run = await runManager.createRun(accepted);
      res.status(202).json({ run, skipped });
    },
  );

  app.get('/api/runs/:runId', (req, res) => {
    res.json({ run: runManager.getPublicRun(req.params.runId) });
  });

  app.get('/api/runs/:runId/payload', (req, res) => {
    res.json(runManager.getAccountingPayloads(req.params.runId));
  });

  app.post('/api/runs/:runId/submit', async (req, res) => {
    if (!accountingGateway.isConfigured()) {
      throw new AppError(
        503,
        'The accounting API is not configured. Add ACCOUNTING_API_KEY to .env and restart the server.',
        { code: 'ACCOUNTING_NOT_CONFIGURED' },
      );
    }
    const result = await runManager.submitRun(req.params.runId, req.body?.invoices);
    res.json(result);
  });

  app.use('/api', (req, res) => {
    sendApiError(res, 404, 'NOT_FOUND', 'No such API endpoint.');
  });

  const indexPath = path.join(cfg.distDir, 'index.html');
  if (fs.existsSync(indexPath)) {
    app.use(
      express.static(cfg.distDir, {
        index: false,
        maxAge: cfg.isProduction ? '1h' : 0,
      }),
    );
  }

  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    if (fs.existsSync(indexPath)) return res.sendFile(indexPath);
    return res
      .status(503)
      .type('text/plain')
      .send('The frontend has not been built yet. Run `npm run build` and restart, or use `npm run dev`.');
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);

    if (error instanceof AppError) {
      return sendApiError(res, error.status, error.code, error.message, error.details);
    }

    if (error instanceof multer.MulterError) {
      const messages = {
        LIMIT_FILE_SIZE: `A file is larger than the ${Math.round(
          cfg.maxFileSizeBytes / (1024 * 1024),
        )} MB limit.`,
        LIMIT_FILE_COUNT: `You can upload at most ${cfg.maxFiles} files at a time.`,
        LIMIT_UNEXPECTED_FILE: 'Unexpected upload field.',
      };
      return sendApiError(
        res,
        error.code === 'LIMIT_FILE_SIZE' ? 413 : 400,
        error.code,
        messages[error.code] || error.message,
      );
    }

    if (error?.type === 'entity.too.large') {
      return sendApiError(res, 413, 'REQUEST_TOO_LARGE', 'The request body is too large.');
    }

    if (error instanceof SyntaxError && error.status === 400) {
      return sendApiError(res, 400, 'INVALID_JSON', 'Request body is not valid JSON.');
    }

    console.error('[server] Unhandled request error:', error);
    return sendApiError(res, 500, 'INTERNAL_ERROR', 'An unexpected server error occurred.');
  });

  return app;
}
