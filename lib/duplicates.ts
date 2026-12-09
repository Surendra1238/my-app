import type { Check, Extracted, LedgerEntry } from "./types";

const norm = (s: string | null) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

// Treat "Acme Ltd", "ACME Limited" and "The Acme Co." as the same vendor.
const vendorKey = (s: string | null) =>
  norm(
    (s ?? "")
      .toLowerCase()
      .replace(/\b(the|ltd|limited|plc|llc|inc|incorporated|pvt|private|co|company|corp|corporation)\b\.?/g, " ")
  );

const sameVendor = (a: string | null, b: string | null) => {
  const x = vendorKey(a);
  const y = vendorKey(b);
  return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
};

/** Compare against invoices already approved in this browser. */
export function duplicateChecks(x: Extracted, ledger: LedgerEntry[]): Check[] {
  const checks: Check[] = [];
  const num = norm(x.invoiceNumber);

  for (const e of ledger) {
    if (num && num === norm(e.invoiceNumber) && sameVendor(x.vendorName, e.vendor)) {
      checks.push({
        id: `dup-exact-${e.invoiceNumber}`,
        severity: "block",
        message: `Possible duplicate: invoice ${e.invoiceNumber} from ${e.vendor} was already approved on ${e.approvedAt.slice(0, 10)}. Do not pay again.`,
        fields: ["invoiceNumber", "vendorName"],
      });
    } else if (
      sameVendor(x.vendorName, e.vendor) &&
      x.total !== null && e.total !== null && Math.abs(x.total - e.total) < 0.005 &&
      x.invoiceDate && x.invoiceDate === e.invoiceDate
    ) {
      checks.push({
        id: `dup-similar-${e.invoiceNumber}`,
        severity: "review",
        message: `Same vendor, date and total as approved invoice ${e.invoiceNumber}, but with a different number. It may be a resubmission.`,
        fields: ["invoiceNumber"],
      });
    }
  }
  return checks;
}
