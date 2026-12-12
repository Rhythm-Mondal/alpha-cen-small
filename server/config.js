import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDir = path.dirname(fileURLToPath(import.meta.url));
export const rootDir = path.resolve(serverDir, '..');

dotenv.config({ path: path.join(rootDir, '.env'), quiet: true });

function readInt(name, fallback, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < min || value > max) {
    console.warn(`[config] Ignoring invalid ${name}=${raw}; using ${fallback}.`);
    return fallback;
  }
  return value;
}

function readNumber(name, fallback, { min = 0, max = 1 } = {}) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number.parseFloat(raw);
  if (!Number.isFinite(value) || value < min || value > max) {
    console.warn(`[config] Ignoring invalid ${name}=${raw}; using ${fallback}.`);
    return fallback;
  }
  return value;
}

function readString(name, fallback = '') {
  const value = process.env[name];
  return value === undefined ? fallback : value.trim();
}

const maxFileSizeMb = readInt('MAX_FILE_SIZE_MB', 50, { min: 1, max: 100 });
const maxTotalUploadMb = readInt('MAX_TOTAL_UPLOAD_MB', 200, { min: 1, max: 1000 });

export const config = {
  rootDir,
  host: readString('HOST', '127.0.0.1'),
  port: readInt('PORT', 3001, { min: 1, max: 65535 }),
  isProduction: process.env.NODE_ENV === 'production',
  confidenceThreshold: readNumber('CONFIDENCE_THRESHOLD', 0.85, {
    min: 0.01,
    max: 1,
  }),
  maxFiles: readInt('MAX_FILES', 50, { min: 1, max: 200 }),
  maxFileSizeBytes: maxFileSizeMb * 1024 * 1024,
  maxTotalUploadBytes: maxTotalUploadMb * 1024 * 1024,
  maxConcurrentExtractions: readInt('MAX_CONCURRENT_EXTRACTIONS', 3, {
    min: 1,
    max: 20,
  }),
  maxConcurrentSubmissions: readInt('MAX_CONCURRENT_SUBMISSIONS', 3, {
    min: 1,
    max: 20,
  }),
  extractionTimeoutMs: readInt('MINDEE_EXTRACTION_TIMEOUT_MS', 590_000, {
    min: 10_000,
    max: 600_000,
  }),
  accountingTimeoutMs: readInt('ACCOUNTING_TIMEOUT_MS', 30_000, {
    min: 1_000,
    max: 300_000,
  }),
  metadataTimeoutMs: readInt('ACCOUNTING_METADATA_TIMEOUT_MS', 4_000, {
    min: 500,
    max: 30_000,
  }),
  logsDir: path.join(rootDir, 'logs'),
  distDir: path.join(rootDir, 'dist'),
  supportedExtensions: ['.pdf', '.png', '.jpg', '.jpeg', '.tif', '.tiff', '.webp', '.heic', '.heif'],
  mindee: {
    apiKey: readString('MINDEE_API_KEY'),
    modelId: readString('MINDEE_MODEL_ID'),
    pollIntervalMs: readInt('MINDEE_POLL_INTERVAL_MS', 1_500, { min: 1_000, max: 30_000 }),
  },
  accounting: {
    apiKey: readString('ACCOUNTING_API_KEY'),
    baseUrl: readString('ACCOUNTING_API_BASE_URL', 'http://localhost:8080').replace(/\/+$/, ''),
  },
};

export function publicBootstrapConfig(cfg = config) {
  return {
    confidenceThreshold: cfg.confidenceThreshold,
    maxFiles: cfg.maxFiles,
    maxFileSizeBytes: cfg.maxFileSizeBytes,
    maxTotalUploadBytes: cfg.maxTotalUploadBytes,
    supportedExtensions: cfg.supportedExtensions,
    mindeeConfigured: Boolean(cfg.mindee.apiKey && cfg.mindee.modelId),
    mindeeApiKeyConfigured: Boolean(cfg.mindee.apiKey),
    mindeeModelConfigured: Boolean(cfg.mindee.modelId),
    accountingConfigured: Boolean(cfg.accounting.apiKey),
  };
}
