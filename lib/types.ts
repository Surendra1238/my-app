export type Conf = "high" | "medium" | "low";

export interface LineItem {
  description: string;
  quantity: number | null;
  unitPrice: number | null;
  amount: number | null;
}

export type FieldKey =
  | "vendorName"
  | "invoiceNumber"
  | "purchaseOrder"
  | "invoiceDate"
  | "dueDate"
  | "currency"
  | "subtotal"
  | "tax"
  | "total";

export interface Extracted {
  documentLooksLikeInvoice: boolean;
  suspiciousInstructions: boolean;
  dateAmbiguous: boolean;
  vendorName: string | null;
  invoiceNumber: string | null;
  purchaseOrder: string | null;
  invoiceDate: string | null; // YYYY-MM-DD
  dueDate: string | null; // YYYY-MM-DD
  currency: string | null; // ISO code, e.g. GBP
  lineItems: LineItem[];
  subtotal: number | null;
  tax: number | null;
  total: number | null;
  confidence: Record<string, Conf>;
  notes: string[];
}

export type Severity = "block" | "review" | "info";

export interface Check {
  id: string;
  severity: Severity;
  message: string;
  fields?: string[];
}

export type Verdict = "ready" | "review" | "blocked";

export interface LedgerEntry {
  vendor: string;
  invoiceNumber: string;
  total: number | null;
  invoiceDate: string | null;
  approvedAt: string;
}
