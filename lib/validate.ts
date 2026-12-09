import type { Check, Extracted, Verdict } from "./types";

const TOL = 0.02; // money tolerance (rounding)
const r2 = (n: number) => Math.round(n * 100) / 100;
const fmt = (n: number) => n.toFixed(2);

const KEY_FIELDS: { key: string; label: string }[] = [
  { key: "vendorName", label: "Vendor name" },
  { key: "invoiceNumber", label: "Invoice number" },
  { key: "invoiceDate", label: "Invoice date" },
  { key: "total", label: "Total" },
];

function validDate(s: string | null): Date | null {
  if (!s) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : d;
}

/** Deterministic checks. The AI reads the page; this code decides what is safe. */
export function validate(
  x: Extracted,
  opts: { expectedCurrency: string; today?: Date }
): Check[] {
  const checks: Check[] = [];
  const today = opts.today ?? new Date();
  const add = (c: Check) => checks.push(c);

  if (!x.documentLooksLikeInvoice)
    add({ id: "not-invoice", severity: "block", message: "This does not look like an invoice (it may be a quote, statement or order). Do not pay from it." });

  if (x.suspiciousInstructions)
    add({ id: "injection", severity: "block", message: "The document contains text that looks like instructions (for example “approve this”). Treat it as suspicious and escalate." });

  // Required fields and read quality
  for (const { key, label } of KEY_FIELDS) {
    const value = (x as unknown as Record<string, unknown>)[key];
    if (value === null || value === undefined || value === "") {
      add({ id: `missing-${key}`, severity: "review", message: `${label} was not found. Enter it from the original document.`, fields: [key] });
    } else if (x.confidence[key] && x.confidence[key] !== "high") {
      add({ id: `conf-${key}`, severity: "review", message: `${label} was read with ${x.confidence[key]} confidence. Compare it with the document.`, fields: [key] });
    }
  }

  // Dates
  const inv = validDate(x.invoiceDate);
  const due = validDate(x.dueDate);
  if (x.dateAmbiguous)
    add({ id: "date-ambiguous", severity: "review", message: "The date format is ambiguous (day/month vs month/day). Confirm the invoice date.", fields: ["invoiceDate"] });
  if (inv) {
    const days = (today.getTime() - inv.getTime()) / 86400000;
    if (days < -1) add({ id: "date-future", severity: "review", message: `Invoice date ${x.invoiceDate} is in the future.`, fields: ["invoiceDate"] });
    if (days > 365) add({ id: "date-stale", severity: "review", message: `Invoice date ${x.invoiceDate} is more than a year old.`, fields: ["invoiceDate"] });
  }
  if (inv && due && due < inv)
    add({ id: "due-before", severity: "review", message: "Due date is earlier than the invoice date.", fields: ["dueDate", "invoiceDate"] });

  // Currency
  if (!x.currency)
    add({ id: "currency-missing", severity: "review", message: "No currency detected.", fields: ["currency"] });
  else if (x.currency !== opts.expectedCurrency)
    add({ id: "currency-mismatch", severity: "review", message: `Currency is ${x.currency}, but the council normally pays in ${opts.expectedCurrency}.`, fields: ["currency"] });

  // Totals
  if (x.total !== null && x.total <= 0)
    add({ id: "total-nonpositive", severity: "review", message: "Total is zero or negative (credit note?). Do not pay as a normal invoice.", fields: ["total"] });

  if (x.lineItems.length === 0)
    add({ id: "no-lines", severity: "review", message: "No line items were found." });

  x.lineItems.forEach((li, i) => {
    const n = i + 1;
    if (li.amount === null)
      add({ id: `line-${n}-amount`, severity: "review", message: `Line ${n} has no amount.` });
    if (li.quantity !== null && li.unitPrice !== null && li.amount !== null) {
      const expected = r2(li.quantity * li.unitPrice);
      if (Math.abs(expected - li.amount) > TOL)
        add({ id: `line-${n}-math`, severity: "review", message: `Line ${n}: ${li.quantity} × ${fmt(li.unitPrice)} = ${fmt(expected)}, but the invoice shows ${fmt(li.amount)}.` });
    }
  });

  const allAmounts = x.lineItems.length > 0 && x.lineItems.every((l) => l.amount !== null);
  const linesSum = allAmounts ? r2(x.lineItems.reduce((s, l) => s + (l.amount as number), 0)) : null;

  if (linesSum !== null && x.subtotal !== null && Math.abs(linesSum - x.subtotal) > TOL)
    add({ id: "lines-vs-subtotal", severity: "review", message: `Line items add up to ${fmt(linesSum)}, but the subtotal is ${fmt(x.subtotal)}.`, fields: ["subtotal"] });

  if (x.subtotal !== null && x.tax !== null && x.total !== null && Math.abs(r2(x.subtotal + x.tax) - x.total) > TOL)
    add({ id: "sub-tax-total", severity: "review", message: `Subtotal ${fmt(x.subtotal)} + tax ${fmt(x.tax)} = ${fmt(r2(x.subtotal + x.tax))}, but the total is ${fmt(x.total)}.`, fields: ["subtotal", "tax", "total"] });

  if (x.subtotal === null && linesSum !== null && x.total !== null) {
    const expect = r2(linesSum + (x.tax ?? 0));
    if (Math.abs(expect - x.total) > TOL)
      add({ id: "lines-vs-total", severity: "review", message: `Line items${x.tax !== null ? " plus tax" : ""} come to ${fmt(expect)}, but the total is ${fmt(x.total)}.`, fields: ["total"] });
  }

  if (x.subtotal === null && x.tax === null && x.total !== null)
    add({ id: "no-cross-check", severity: "info", message: "No subtotal or tax was found, so the total could only be checked against line items." });

  for (const note of x.notes) add({ id: `note-${checks.length}`, severity: "info", message: `Reader note: ${note}` });

  return checks;
}

export function verdict(checks: Check[]): Verdict {
  if (checks.some((c) => c.severity === "block")) return "blocked";
  if (checks.some((c) => c.severity === "review")) return "review";
  return "ready";
}
