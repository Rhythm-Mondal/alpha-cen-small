# Invoice Intake

A local Node application that reads PDF and image invoices with **Mindee v2 Extraction**, puts the extraction in front of a human for review, and posts approved records to an accounting API one invoice at a time.

The React + Tailwind front end is a single page: choose files or a folder, watch extraction progress, edit and approve records, then see exactly what was posted and what failed.

## Features

- **Single file or recursive folder intake** — choose files, choose a folder, or drag files/folders onto the upload card.
- **Mindee v2 async batch processing** — every file is enqueued as its own inference against your configured Extraction model, then polled independently with configurable concurrency.
- **Accordion review UI** — each invoice shows its number, file name, supplier, checkbox, and average confidence in the header.
- **Low-confidence review flags** — fields and line items below `CONFIDENCE_THRESHOLD` are outlined or shaded in red.
- **Editable line items** — descriptions, quantities, units, unit prices, amounts, and tax codes can all be corrected. Lines can be added or removed.
- **Partner matching** — suppliers are matched against the accounting API's `/partners` directory by registration number, exact name, alias, or containment. The user can always override the partner code.
- **Recalculated totals** — subtotal, tax, and total are computed on the server from the edited line amounts and tax codes before posting, so they match the accounting API's validation rules.
- **Independent submissions** — selected invoices are posted in parallel with per-request timeouts. One failure is reported without stopping the rest.
- **Results popup** — clear grouped lists of posted and failed invoices, including API status codes and error messages.
- **Per-run audit log** — a text log is written to `logs/` for every intake run, covering enqueueing, extraction, and submission.
- **Secrets stay server-side** — neither the Mindee nor the accounting API key is exposed to the browser.

## Requirements

- Node.js 22.12 or newer
- A **Mindee v2 API key** and a **custom Mindee Extraction model ID**
- An accounting API exposing `POST /invoices` with an `X-API-KEY` header

The included `accounting_api.py` is a self-contained mock for local testing. It expects partner codes from its partner master and supports Japanese yen invoices with `T10` (10%) and `T08` (8%) tax codes.

## Setup

```powershell
npm install
Copy-Item .env.example .env
```

Open `.env` and set:

```dotenv
MINDEE_API_KEY=your-mindee-v2-api-key
MINDEE_MODEL_ID=your-extraction-model-id

ACCOUNTING_API_BASE_URL=http://localhost:8080
ACCOUNTING_API_KEY=demo-key-1234
```

`MINDEE_MODEL_ID` is the UUID of the custom Extraction model to use. Both Mindee settings are required; uploads stay disabled until they are present.

`ACCOUNTING_API_BASE_URL` is the base URL only. The app calls `{base}/invoices`, as well as the optional `{base}/partners` and `{base}/tax-codes` endpoints for partner matching and tax codes. Tax codes come from `/tax-codes`; the built-in `T10`/`T08` pair is only used as a fallback if that endpoint is unavailable or returns no valid entries. If the partner directory is unavailable, partner codes can be selected or entered manually.

To run the bundled accounting mock, in a second terminal:

```powershell
python accounting_api.py
```

It listens on `http://localhost:8080` with the API key `demo-key-1234`.

### Development

```powershell
npm run dev
```

- Front end: `http://localhost:5173`
- API server: `http://127.0.0.1:3001`
- Vite proxies `/api` to the server.

### Production

```powershell
npm run build
npm start
```

The Node server serves the built front end and the API from `http://127.0.0.1:3001`.

## How to use it

1. **Upload** a PDF or image, use **Choose folder** for a whole folder (or drag one in). All supported PDFs and images found recursively are included.
2. **Wait for extraction** — the progress view polls the server until every document has completed or failed.
3. **Review** — open each accordion. Red shading/outlines indicate low confidence or fields needing attention. Edit the header fields and table as needed.
4. **Select** individual invoices or use **Select all**, then click **Post selected**.
5. **Review the result popup** — it lists every posted and failed invoice. Close it to return to the upload screen.
6. **Audit** the run in `logs/run-*.log`.

Supported formats: PDF, PNG, JPG/JPEG, TIFF/TIF, WebP, HEIC/HEIF. Per-file and per-batch limits are configurable (defaults: 50 MB each, up to 50 files, 200 MB total).

## Mindee extraction model fields

Mindee Extraction models have schema-specific field names. The server maps the result fields using common aliases, including:

| Accounting value | Recognised extraction fields (examples) |
| --- | --- |
| Invoice number | `invoice_number`, `invoice_no`, `invoice_id`, `invoice_reference` |
| Issue date | `issue_date`, `invoice_date`, `date` |
| Due date | `due_date`, `payment_due_date` |
| Supplier | `supplier_name`, `supplier`, `vendor_name`, nested `supplier.name` |
| Line items | `line_items`, `lines`, `invoice_items`, `items` (list of objects) |
| Line description | `description`, `item_description`, `product_name`, `item` |
| Quantity / unit | `quantity` / `unit`, `unit_measure` |
| Unit price / amount | `unit_price` / `amount`, `total_amount`, `line_total` |
| Tax | `tax_code`, `tax_rate`, `tax_percentage` |
| Partner code | `partner_code`, `vendor_code`, `supplier_code` (optional) |

The model may return a flat schema or nest fields inside objects. Fields that cannot be found, and lines missing required values, open in the review screen with warnings and editable blanks. If your model has no supplier field, the partner is simply selected manually — no supplier warning is shown.

### Confidence levels

Mindee v2 returns categorical confidence (`Certain`, `High`, `Medium`, `Low`). The UI compares them against the numeric `CONFIDENCE_THRESHOLD` using this mapping:

| Mindee level | Score |
| --- | --- |
| `Certain` | 100% |
| `High` | 90% |
| `Medium` | 70% |
| `Low` | 40% |

With the default threshold of `0.85`, `Certain` and `High` pass; `Medium` and `Low` trigger review highlighting. The line confidence column shows the Mindee label directly.

## Configuration

All settings are environment variables in `.env`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Server bind address |
| `PORT` | `3001` | Express API/server port |
| `MINDEE_API_KEY` | — | Mindee v2 API key (required) |
| `MINDEE_MODEL_ID` | — | Custom Mindee Extraction model ID (required) |
| `ACCOUNTING_API_BASE_URL` | `http://localhost:8080` | Accounting API base |
| `ACCOUNTING_API_KEY` | — | Sent as `X-API-KEY` to the accounting API |
| `CONFIDENCE_THRESHOLD` | `0.85` | Scores below this are flagged for review |
| `MAX_FILES` | `50` | Maximum files in one batch |
| `MAX_FILE_SIZE_MB` | `50` | Maximum size of one file |
| `MAX_TOTAL_UPLOAD_MB` | `200` | Maximum combined batch size |
| `MAX_CONCURRENT_EXTRACTIONS` | `3` | Concurrent Mindee jobs |
| `MAX_CONCURRENT_SUBMISSIONS` | `3` | Concurrent accounting POSTs |
| `MINDEE_EXTRACTION_TIMEOUT_MS` | `590000` | Maximum time per Mindee job |
| `MINDEE_POLL_INTERVAL_MS` | `1500` | Mindee job polling interval |
| `ACCOUNTING_TIMEOUT_MS` | `30000` | Timeout per accounting request |

The SDK itself supports `MINDEE_V2_API_HOST` and `MINDEE_REQUEST_TIMEOUT` if a non-default Mindee transport configuration is ever needed.

## How the server works

### Intake and extraction

`POST /api/intake` accepts a multipart `files` batch plus relative-path metadata. It creates a run and returns immediately with `202`; extraction continues in the background. The browser polls `GET /api/runs/:runId` until the run is ready.

For each file the server:

1. Creates an in-memory `BufferInput` and calls the official Mindee v2 SDK:

   ```js
   client.enqueue(mindee.product.Extraction, input, {
     modelId,
     alias: filename,
     confidence: true,
   });
   ```

   Every document is a separate inference request. No multi-file request is sent.

2. Saves the job ID in the run log and polls the returned job with `redirect=false` until it is `Processed` or `Failed`.
3. Retrieves the result from the returned `result_url` and reads `inference.result.fields`.
4. Normalizes the model-specific fields, maps tax rates to accounting tax codes, and matches the supplier to a partner.
5. Records extraction success/failure in the run log.

Each worker has its own try/catch, so one unreadable document does not stop the batch. Polling is used instead of webhooks because this app’s own UI consumes the results.

### Submission

`POST /api/runs/:runId/submit` receives the selected, edited invoices. For each invoice the server:

1. Validates required strings, YYYY-MM-DD dates, whole-number JPY amounts, and known tax codes.
2. Rebuilds the exact body shape from `output_body_example.json`.
3. Recalculates `subtotal`, `tax_amount`, and `total_amount` using the accounting API's per-tax-code floor rules.
4. POSTs it individually to `{ACCOUNTING_API_BASE_URL}/invoices` with `X-API-KEY`.
5. Logs the result and returns a combined success/failure list.

Requests run concurrently, and every individual call has a hard timeout. Validation failures become failed items in the results popup rather than aborting the rest of the batch.

## API surface

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/bootstrap` | Public config flags, partner directory, tax codes |
| `POST` | `/api/intake` | Upload a batch and start extraction |
| `GET` | `/api/runs/:runId` | Poll extraction progress and results |
| `POST` | `/api/runs/:runId/submit` | Post selected invoices |

## Logs

Every accepted batch writes one file:

```text
logs/run-2026-12-12T09-30-00-000Z-1a2b3c4d.log
```

The file contains timestamped events for run creation, metadata lookup, each Mindee enqueue/job ID, extraction completion/failure, each submission attempt/result, and the final summary. It also records the model’s returned top-level field names to help diagnose schema mismatches. API keys are never written to logs. Log files are git-ignored but the `logs/` directory is retained.

## Notes and limitations

- The submission contract is JPY-only, matching the provided `output_body_example.json` and mock accounting API. Extracted amounts are rounded to whole yen.
- Mindee returns a supplier, not an accounting partner code. A code is inferred from the supplier/registration data; a missing match is highlighted and must be selected or entered manually.
- Lines with a tax rate that cannot be matched default to the first configured tax code and are flagged. Unknown tax codes block that invoice's submission.
- The built-in `T10`/`T08` tax codes are fallbacks only. They are used when `/tax-codes` is unavailable, and the UI displays a warning when that fallback is active. Keep `/tax-codes` available on the accounting API so codes and rates come from the API.
- Runs live in server memory. Restarting the server while a batch is processing or awaiting review loses that in-memory batch (logs remain on disk).
- The accounting API response contract is taken from `accounting_api.py`: HTTP 2xx plus `{ success: true, data: { accounting_id } }` is treated as success; any other result is surfaced in the popup.

## References

- [Mindee Extraction Models](https://docs.mindee.com/integrations/api-reference/extraction-models)
- [Mindee SDK: send a file or URL](https://docs.mindee.com/integrations/client-libraries-sdk/send-a-file-or-url)
- [Mindee extraction results and confidence](https://docs.mindee.com/extraction-models/sdk-integration/extraction-result)
