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

## Running the server without the front end

The Express server does not depend on the React app. The front end is optional static content: the server serves `dist/` only when a build exists, and `npm start` runs the API alone.

```powershell
npm install
Copy-Item .env.example .env   # first run only, then fill in the keys
npm start                     # same as: node server/index.js
```

- `npm run build` is not needed for API-only use, and `npm run dev` (which also starts Vite) is only for front-end development.
- Without `dist/index.html`, non-API `GET` requests (including `/`) return `503` with "The frontend has not been built yet". Every `/api/*` route works normally.
- The server listens on `HOST`:`PORT` from `.env`, by default `http://127.0.0.1:3001`.
- `MINDEE_API_KEY` and `MINDEE_MODEL_ID` must be set before `/api/intake` accepts uploads; `ACCOUNTING_API_KEY` must be set before `/api/runs/:runId/submit` posts anything.
- Runs are kept in server memory. Upload, polling, and submission must all reach the same server process; restarting the server discards any run that has not been submitted.
- The API has no authentication of its own. Keep the default `HOST=127.0.0.1` unless the surrounding network is trusted.

### Using Postman

The API can be driven entirely from Postman. No front end, scripts, or Postman pre-request/test code are needed. Start the server first, then set a Postman environment variable `baseUrl` to `http://127.0.0.1:3001` (or paste full URLs).

1. **Check the setup.** Send `GET {{baseUrl}}/api/bootstrap`. Uploads require `config.mindeeConfigured: true`; submissions require `config.accountingConfigured: true`.

2. **Upload the invoices.** Create `POST {{baseUrl}}/api/intake` and use **Body → form-data**:
   - Add a `files` row with type **File** and choose an invoice. Add one more `files` row for each additional file.
   - Optionally add a `metadata` row with type **Text** and a JSON array in the same file order, for example `[{"path":"invoice.pdf"}]`.

   Leave the `Content-Type` header unset — Postman adds the multipart boundary. The `202` response contains `run.id` and the document IDs.

3. **Wait for extraction.** Create `GET {{baseUrl}}/api/runs/<run.id>` and press **Send** again until `run.status` is `ready`. Each document is then `completed` or `failed`; a completed document's `invoice` contains the extracted fields to submit.

4. **Get the accounting-ready payloads (optional).** Send `GET {{baseUrl}}/api/runs/<run.id>/payload`. It returns one `payload` per completed document, ready to post to the accounting API, plus `errors` for any invoice that still needs corrections. Nothing is sent to the accounting API.

5. **Submit the invoices.** Create `POST {{baseUrl}}/api/runs/<run.id>/submit`, choose **Body → raw → JSON**, and send a body like this, using the document IDs and invoice values from the run response:

```json
{
  "invoices": [
    {
      "documentId": "f3d9e2a1-...",
      "data": {
        "partner_code": "P001",
        "invoice_number": "INV-001",
        "issue_date": "2026-12-01",
        "due_date": "2026-12-31",
        "lines": [
          {
            "description": "Consulting",
            "quantity": 2,
            "unit": "h",
            "unit_price": 5000,
            "amount": 10000,
            "tax_code": "T10"
          }
        ]
      }
    }
  ]
}
```

The field rules and response shape are under `POST /api/runs/:runId/submit` below. A run can be submitted only once; if validation fails, the run is already marked `submitted`, so start a new intake run to retry.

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

Each worker has its own try/catch, so one unreadable document does not stop the batch. Polling is used instead of webhooks because clients (the bundled UI or a standalone API consumer) read results by polling the run.

### Submission

`POST /api/runs/:runId/submit` receives the selected, edited invoices. For each invoice the server:

1. Validates required strings, YYYY-MM-DD dates, whole-number JPY amounts, and known tax codes.
2. Rebuilds the exact body shape from `output_body_example.json`.
3. Recalculates `subtotal`, `tax_amount`, and `total_amount` using the accounting API's per-tax-code floor rules.
4. POSTs it individually to `{ACCOUNTING_API_BASE_URL}/invoices` with `X-API-KEY`.
5. Logs the result and returns a combined success/failure list.

Requests run concurrently, and every individual call has a hard timeout. Validation failures become failed items in the results popup rather than aborting the rest of the batch.

## API reference

All endpoints are served from the same host and port as the app (default `http://127.0.0.1:3001`). Request and response bodies are JSON except `POST /api/intake`, which is `multipart/form-data`. Errors share one shape:

```json
{
  "error": {
    "code": "RUN_NOT_FOUND",
    "message": "This intake run could not be found.",
    "details": null
  }
}
```

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/bootstrap` | Public config flags, partner directory, tax codes |
| `POST` | `/api/intake` | Upload a batch and start extraction |
| `GET` | `/api/runs/:runId` | Poll extraction progress and results |
| `GET` | `/api/runs/:runId/payload` | Return accounting-ready payloads without submitting |
| `POST` | `/api/runs/:runId/submit` | Post selected invoices |

### `GET /api/bootstrap`

Returns the client-safe configuration plus the accounting API's partner and tax-code directories. No request body.

```json
{
  "config": {
    "confidenceThreshold": 0.85,
    "maxFiles": 50,
    "maxFileSizeBytes": 52428800,
    "maxTotalUploadBytes": 209715200,
    "supportedExtensions": [".pdf", ".png", ".jpg", ".jpeg", ".tif", ".tiff", ".webp", ".heic", ".heif"],
    "mindeeConfigured": true,
    "mindeeApiKeyConfigured": true,
    "mindeeModelConfigured": true,
    "accountingConfigured": true
  },
  "partners": [
    {
      "partner_code": "P001",
      "name": "Example Co., Ltd.",
      "aliases": ["Example"],
      "registration_no": "1234567890123"
    }
  ],
  "taxCodes": [
    { "tax_code": "T10", "rate": 0.1, "label": "Consumption tax 10%" },
    { "tax_code": "T08", "rate": 0.08, "label": "Consumption tax 8%" }
  ],
  "accountingMetadata": {
    "available": true,
    "partnerDirectoryAvailable": true,
    "taxCodesFromApi": true,
    "warnings": []
  }
}
```

`partners` and `taxCodes` come from the accounting API's `/partners` and `/tax-codes` endpoints. Successful metadata is cached for 5 minutes; failures for 15 seconds. `warnings` lists accounting metadata errors (for example, a missing `ACCOUNTING_API_KEY` or an unreachable accounting API). The built-in `T10`/`T08` codes are returned as a fallback when `/tax-codes` is unavailable.

### `POST /api/intake`

Starts an extraction run with `multipart/form-data`:

| Field | Required | Description |
| --- | --- | --- |
| `files` | Yes | One or more PDF/image files. Repeat the field once per file. |
| `metadata` | No | JSON array in the same order as `files`: `[{ "path": "folder/invoice.pdf" }]`. Used for the display path; defaults to the uploaded file name. |

The server responds immediately with `202 Accepted`; extraction continues in the background:

```json
{
  "run": {
    "id": "8a1c2b3d-...",
    "status": "processing",
    "createdAt": "2026-12-12T09:30:00.000Z",
    "finishedAt": null,
    "logFile": "logs/run-2026-12-12T09-30-00-000Z-1a2b3c4d.log",
    "confidenceThreshold": 0.85,
    "taxCodes": [],
    "taxCodesFromApi": false,
    "partners": [],
    "metadataWarnings": [],
    "counts": { "total": 2, "completed": 0, "failed": 0, "queued": 2 },
    "documents": [
      {
        "id": "f3d9e2a1-...",
        "fileName": "invoice.pdf",
        "relativePath": "invoice.pdf",
        "mimeType": "application/pdf",
        "sizeBytes": 84213,
        "status": "queued",
        "pageCount": null,
        "error": null,
        "invoice": null
      }
    ]
  },
  "skipped": []
}
```

The run's `taxCodes`, `partners`, and `metadataWarnings` are empty in the immediate `202` response; they are filled in once the background metadata lookup completes.

Common errors: `400 NO_FILES`, `400 NO_SUPPORTED_FILES` (with `details.skipped`), `413 UPLOAD_TOO_LARGE`, `413 LIMIT_FILE_SIZE`, `400 LIMIT_FILE_COUNT`, and `503 MINDEE_NOT_CONFIGURED`.

### `GET /api/runs/:runId`

Returns `{ "run": { ... } }` using the same shape as the intake response. `run.status` is `processing` while extraction runs, `ready` when it finishes (even if some documents failed), `submitting` while a submission is in flight, and `submitted` afterwards. Poll until `ready`.

Each document moves from `queued` to `processing` to `completed` or `failed`. A completed document has an `invoice` object in the editable shape expected by the submit endpoint:

```json
{
  "invoice_number": "INV-001",
  "supplier_name": "Example Co., Ltd.",
  "issue_date": "2026-12-01",
  "due_date": "2026-12-31",
  "currency": "JPY",
  "partner_code": "P001",
  "partner_name": "Example Co., Ltd.",
  "lines": [
    {
      "description": "Consulting",
      "quantity": 2,
      "unit": "h",
      "unit_price": 5000,
      "amount": 10000,
      "tax_code": "T10",
      "confidence": 0.9,
      "confidence_label": "High",
      "confidence_by_field": {},
      "warnings": [],
      "needs_attention": false
    }
  ],
  "confidence": 0.9,
  "field_confidence": { "invoice_number": 0.9, "date": 0.9, "due_date": 0.9 },
  "warnings": [],
  "needs_attention": false
}
```

`needs_attention` is `true` when any warning exists, a line needs attention, the average confidence is below `CONFIDENCE_THRESHOLD`, or no partner could be matched. A failed document instead has `status: "failed"` and an `error` object with `code`, `message`, and optional `details`.

A missing or pruned run returns `404 RUN_NOT_FOUND`.

### `GET /api/runs/:runId/payload`

Converts every completed document in the run into the exact body that would be sent to the accounting API, without sending it. No request body is needed; the run ID is the only input.

```json
{
  "runId": "8a1c2b3d-...",
  "invoices": [
    {
      "documentId": "f3d9e2a1-...",
      "fileName": "invoice.pdf",
      "payload": {
        "partner_code": "P001",
        "invoice_number": "INV-001",
        "issue_date": "2026-12-01",
        "due_date": "2026-12-31",
        "currency": "JPY",
        "lines": [
          {
            "description": "Consulting",
            "quantity": 2,
            "unit": "h",
            "unit_price": 5000,
            "amount": 10000,
            "tax_code": "T10"
          }
        ],
        "subtotal": 10000,
        "tax_amount": 1000,
        "total_amount": 11000
      },
      "errors": []
    },
    {
      "documentId": "b7e1c3d4-...",
      "fileName": "missing-fields.pdf",
      "payload": null,
      "errors": ["Partner code is required.", "Issue date must be a valid YYYY-MM-DD date."]
    }
  ],
  "skipped": [
    {
      "documentId": "c4a2f6b8-...",
      "fileName": "unreadable.pdf",
      "status": "failed",
      "error": { "code": "MINDEE_JOB_FAILED", "message": "..." }
    }
  ]
}
```

- The payload is built from each completed document's stored `invoice` — the same object `GET /api/runs/:runId` returns — so it reflects the extraction as-is. This endpoint takes no edits; to correct fields, use the front end or send edited `data` to `POST /api/runs/:runId/submit`.
- Validation and total recalculation are identical to submission (`buildInvoicePayload`), so a non-null `payload` can be sent to the accounting API as-is, with `X-API-KEY` and `Content-Type: application/json`.
- Invoices with validation errors return `payload: null` and an `errors` list. Documents that failed extraction appear in `skipped`, not `invoices`.
- Errors: `404 RUN_NOT_FOUND`; `409 RUN_NOT_READY` while the run is still processing. A finished run remains readable after it has been submitted, until it is pruned or the server restarts.

### `POST /api/runs/:runId/submit`

Posts selected invoices to the accounting API. Body:

```json
{
  "invoices": [
    {
      "documentId": "f3d9e2a1-...",
      "data": {
        "partner_code": "P001",
        "invoice_number": "INV-001",
        "issue_date": "2026-12-01",
        "due_date": "2026-12-31",
        "lines": [
          {
            "description": "Consulting",
            "quantity": 2,
            "unit": "h",
            "unit_price": 5000,
            "amount": 10000,
            "tax_code": "T10"
          }
        ]
      }
    }
  ]
}
```

- `documentId` must identify a `completed` document in the run.
- `data` is the editable invoice state — normally `run.documents[].invoice`, with any corrections applied. Extra fields such as `confidence` are ignored.
- `subtotal`, `tax_amount`, and `total_amount` are always recalculated on the server from each line's `amount` and `tax_code`; client-supplied totals are ignored. Tax is floored per tax code, matching the accounting API.
- Validation: `partner_code` and `invoice_number` must be non-empty, both dates must be valid `YYYY-MM-DD` with `due_date >= issue_date`, at least one line is required, and each line needs a `description`, `unit`, whole-number `amount`, and a known `tax_code`. `quantity` and `unit_price` may be null but must otherwise be whole numbers. Currency is fixed to `JPY`.

The response reports every invoice independently:

```json
{
  "runId": "8a1c2b3d-...",
  "logFile": "logs/run-2026-12-12T09-30-00-000Z-1a2b3c4d.log",
  "summary": { "total": 1, "successful": 1, "failed": 0 },
  "results": [
    {
      "documentId": "f3d9e2a1-...",
      "fileName": "invoice.pdf",
      "invoiceNumber": "INV-001",
      "success": true,
      "status": 201,
      "accountingId": "ACC-0001",
      "errorCode": null,
      "errorMessage": null
    }
  ]
}
```

A failed item has `success: false` and either a `VALIDATION_ERROR` (the invoice was not sent) or an accounting API error such as `HTTP_400`, `ACCOUNTING_TIMEOUT`, or `ACCOUNTING_NETWORK_ERROR`. One failure does not stop the other invoices.

Endpoint errors: `400 NO_INVOICES_SELECTED`, `400 INVALID_SELECTION`, `400 INVOICE_NOT_READY`, `404 RUN_NOT_FOUND`, `409 RUN_NOT_READY`, `409 SUBMISSION_IN_PROGRESS`, `409 ALREADY_SUBMITTED`, and `503 ACCOUNTING_NOT_CONFIGURED`. A run can be submitted only once: once submission begins, its status becomes `submitted` even when individual invoices failed, and later submit calls return `409 ALREADY_SUBMITTED`.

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
