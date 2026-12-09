import type { Conf, Extracted, LineItem } from "./types";

const str = (v: unknown): string | null => {
  if (typeof v === "string") return v.trim() ? v.trim() : null;
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return null;
};

const num = (v: unknown): number | null => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v.replace(/[^0-9.\-]/g, ""));
    return Number.isFinite(n) ? n : null;
  }
  return null;
};

const isoDate = (v: unknown): string | null => {
  const s = str(v);
  return s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
};

const conf = (v: unknown): Conf =>
  v === "high" || v === "medium" || v === "low" ? v : "low";

const CONF_KEYS = [
  "vendorName",
  "invoiceNumber",
  "purchaseOrder",
  "invoiceDate",
  "dueDate",
  "currency",
  "subtotal",
  "tax",
  "total",
  "lineItems",
];

/** Turn whatever the model returned into a safe, fully-typed object. */
export function normalize(raw: unknown): Extracted {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rc = (r.confidence && typeof r.confidence === "object" ? r.confidence : {}) as Record<string, unknown>;

  const confidence: Record<string, Conf> = {};
  for (const k of CONF_KEYS) confidence[k] = conf(rc[k]);

  const items = Array.isArray(r.lineItems) ? r.lineItems : [];
  const lineItems: LineItem[] = items.map((it) => {
    const o = (it && typeof it === "object" ? it : {}) as Record<string, unknown>;
    return {
      description: str(o.description) ?? "",
      quantity: num(o.quantity),
      unitPrice: num(o.unitPrice),
      amount: num(o.amount),
    };
  });

  const currency = str(r.currency)?.toUpperCase() ?? null;

  return {
    documentLooksLikeInvoice: r.documentLooksLikeInvoice !== false,
    suspiciousInstructions: r.suspiciousInstructions === true,
    dateAmbiguous: r.dateAmbiguous === true,
    vendorName: str(r.vendorName),
    invoiceNumber: str(r.invoiceNumber),
    purchaseOrder: str(r.purchaseOrder),
    invoiceDate: isoDate(r.invoiceDate),
    dueDate: isoDate(r.dueDate),
    currency: currency && /^[A-Z]{3}$/.test(currency) ? currency : null,
    lineItems,
    subtotal: num(r.subtotal),
    tax: num(r.tax),
    total: num(r.total),
    confidence,
    notes: Array.isArray(r.notes) ? r.notes.map(str).filter((n): n is string => !!n) : [],
  };
}
