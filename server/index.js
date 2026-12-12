import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { config } from './config.js';

const thisFile = fileURLToPath(import.meta.url);

export function startServer() {
  const app = createApp();
  const server = app.listen(config.port, config.host, () => {
    const host = config.host === '0.0.0.0' ? 'localhost' : config.host;
    console.log(`\nInvoice intake server: http://${host}:${config.port}`);
    if (!config.mindee.apiKey) {
      console.warn('  [setup] MINDEE_API_KEY is not set — uploads are disabled until it is configured.');
    }
    if (!config.mindee.modelId) {
      console.warn('  [setup] MINDEE_MODEL_ID is not set — uploads are disabled until the extraction model is configured.');
    }
    if (!config.accounting.apiKey) {
      console.warn('  [setup] ACCOUNTING_API_KEY is not set — submissions will fail until it is configured.');
    }
    console.log(`  Logs: ${path.join(config.rootDir, 'logs')}\n`);
  });
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(thisFile)) {
  startServer();
}
