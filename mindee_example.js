import * as mindee from "mindee";

const client = new mindee.Client({
  apiKey: process.env.MINDEE_API_KEY,
});

const modelId = "YOUR_INVOICE_MODEL_ID";
const webhookId = "YOUR_WEBHOOK_ENDPOINT_ID";

// Each path is submitted as its own invoice request.
const files = [
  "./invoices/invoice-001.pdf",
  "./invoices/invoice-002.pdf",
  "./invoices/invoice-003.pdf",
];

for (const [index, filePath] of files.entries()) {
  try {
    const input = new mindee.PathInput({ inputPath: filePath });

    const response = await client.enqueue(
      mindee.product.Extraction,
      input,
      {
        modelId,
        webhookIds: [webhookId],
        alias: `invoice-${index + 1}`,
      },
    );

    // Save this ID so you can track the job if needed.
    console.log(`Queued ${filePath}; job ID: ${response.job.id}`);
  } catch (error) {
    console.error(`Could not enqueue ${filePath}:`, error);
  }
}