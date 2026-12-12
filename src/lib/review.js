let fallbackKey = 0;

export function newLineKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  fallbackKey += 1;
  return `line-${Date.now()}-${fallbackKey}`;
}

export function createEmptyLine(taxCode = 'T10') {
  return {
    key: newLineKey(),
    description: '',
    quantity: null,
    unit: 'pcs',
    unit_price: null,
    amount: 0,
    tax_code: taxCode,
    confidence: null,
    confidence_by_field: {},
    warnings: [],
    needs_attention: false,
  };
}

export function prepareReviewDocuments(run) {
  return run.documents
    .filter((document) => document.status === 'completed' && document.invoice)
    .map((document) => ({
      ...document,
      invoice: {
        ...document.invoice,
        lines: document.invoice.lines.map((line) => ({
          ...line,
          key: newLineKey(),
        })),
      },
    }));
}

export function toSubmissionInvoice(document) {
  const invoice = document.invoice;
  return {
    documentId: document.id,
    data: {
      partner_code: invoice.partner_code,
      invoice_number: invoice.invoice_number,
      supplier_name: invoice.supplier_name,
      issue_date: invoice.issue_date,
      due_date: invoice.due_date,
      currency: 'JPY',
      lines: invoice.lines.map((line) => ({
        description: line.description,
        quantity: line.quantity,
        unit: line.unit,
        unit_price: line.unit_price,
        amount: line.amount,
        tax_code: line.tax_code,
      })),
    },
  };
}
