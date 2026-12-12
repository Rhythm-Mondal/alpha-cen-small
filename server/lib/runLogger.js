import fs from 'node:fs/promises';
import path from 'node:path';

function safeJson(value) {
  try {
    return JSON.stringify(value);
  } catch {
    return JSON.stringify({ note: 'Unserializable log details' });
  }
}

/**
 * One human-readable, append-only log per intake run. Writes are serialized so
 * concurrent extraction workers cannot interleave partial lines.
 */
export async function createRunLogger({ logsDir, rootDir, runId, startedAt }) {
  await fs.mkdir(logsDir, { recursive: true });

  const stamp = startedAt.toISOString().replace(/[:.]/g, '-');
  const fileName = `run-${stamp}-${runId.slice(0, 8)}.log`;
  const filePath = path.join(logsDir, fileName);
  const relativePath = path.relative(rootDir, filePath).split(path.sep).join('/');

  const header = [
    '# Invoice intake run',
    `# Run ID: ${runId}`,
    `# Started: ${startedAt.toISOString()}`,
    '',
  ].join('\n');

  await fs.writeFile(filePath, header, 'utf8');

  let writeQueue = Promise.resolve();
  let failedWrites = 0;

  function write(level, event, details) {
    const suffix = details === undefined ? '' : ` ${safeJson(details)}`;
    const line = `${new Date().toISOString()} [${level}] ${event}${suffix}\n`;
    writeQueue = writeQueue
      .then(() => fs.appendFile(filePath, line, 'utf8'))
      .catch((error) => {
        failedWrites += 1;
        if (failedWrites <= 3) {
          console.error(`[run ${runId}] Could not append to log:`, error.message);
        }
      });
    return writeQueue;
  }

  return {
    filePath,
    relativePath,
    info(event, details) {
      return write('info', event, details);
    },
    warn(event, details) {
      return write('warn', event, details);
    },
    error(event, details) {
      return write('error', event, details);
    },
    async flush() {
      await writeQueue;
    },
  };
}
