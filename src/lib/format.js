const yenFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'JPY',
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat('en-US');

export function formatYen(value) {
  const number = Number(value);
  return Number.isFinite(number) ? yenFormatter.format(number) : '—';
}

export function formatNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? numberFormatter.format(number) : '—';
}

export function formatConfidence(value) {
  const number = Number(value);
  if (value === null || value === undefined || !Number.isFinite(number)) return '—';
  return `${Math.round(number * 100)}%`;
}

export function confidenceTone(value, threshold) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return 'unknown';
  }
  return Number(value) < threshold ? 'low' : 'high';
}

export function formatBytes(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value < 0) return '—';
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

export function fileNameFromPath(filePath) {
  if (typeof filePath !== 'string' || !filePath) return '';
  return filePath.split(/[\\/]/).pop() ?? filePath;
}

export function shortPath(filePath, maxLength = 54) {
  if (typeof filePath !== 'string' || filePath.length <= maxLength) return filePath;
  return `…${filePath.slice(-(maxLength - 1))}`;
}

export function pluralize(count, singular, plural = `${singular}s`) {
  return `${formatNumber(count)} ${count === 1 ? singular : plural}`;
}
