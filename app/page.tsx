"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Check, Extracted, FieldKey, LedgerEntry } from "../lib/types";
import { validate, verdict } from "../lib/validate";
import { duplicateChecks } from "../lib/duplicates";

const EXPECTED_CURRENCY = process.env.NEXT_PUBLIC_EXPECTED_CURRENCY || "GBP";
const LEDGER_KEY = "approved-invoices-v1";

const FIELDS: { key: FieldKey; label: string; type: "text" | "date" | "number" }[] = [
  { key: "vendorName", label: "Vendor", type: "text" },
  { key: "invoiceNumber", label: "Invoice number", type: "text" },
  { key: "purchaseOrder", label: "PO number", type: "text" },
  { key: "invoiceDate", label: "Invoice date", type: "date" },
  { key: "dueDate", label: "Due date", type: "date" },
  { key: "currency", label: "Currency", type: "text" },
  { key: "subtotal", label: "Subtotal", type: "number" },
  { key: "tax", label: "Tax", type: "number" },
  { key: "total", label: "Total", type: "number" },
];

const money = (n: number | null) => (n === null ? "—" : n.toFixed(2));

function loadLedger(): LedgerEntry[] {
  try {
    const raw = localStorage.getItem(LEDGER_KEY);
    return raw ? (JSON.parse(raw) as LedgerEntry[]) : [];
  } catch {
    return [];
  }
}
function saveLedger(l: LedgerEntry[]) {
  try {
    localStorage.setItem(LEDGER_KEY, JSON.stringify(l));
  } catch {
    /* storage unavailable: duplicate memory lasts only for this page view */
  }
}

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [data, setData] = useState<Extracted | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => setLedger(loadLedger()), []);
  useEffect(() => {
    if (!file) return setPreviewUrl(null);
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const checks: Check[] = useMemo(
    () => (data ? [...duplicateChecks(data, ledger), ...validate(data, { expectedCurrency: EXPECTED_CURRENCY })] : []),
    [data, ledger]
  );
  const status = verdict(checks);
  const flagged = new Set(checks.flatMap((c) => c.fields ?? []));
  const order = { block: 0, review: 1, info: 2 } as const;
  const sorted = [...checks].sort((a, b) => order[a.severity] - order[b.severity]);
  const needsLook = checks.filter((c) => c.severity !== "info").length;

  function reset() {
    setFile(null); setData(null); setError(null); setConfirmed(false);
  }

  async function onPick(f: File | null) {
    setMessage(null); setData(null); setError(null); setConfirmed(false);
    setFile(f);
    if (!f) return;
    setLoading(true);
    try {
      const body = new FormData();
      body.append("file", f);
      const res = await fetch("/api/extract", { method: "POST", body });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Extraction failed.");
      setData(json.extracted as Extracted);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Extraction failed.");
    } finally {
      setLoading(false);
    }
  }

  function setField(key: FieldKey, type: string, value: string) {
    if (!data) return;
    const v = type === "number" ? (value === "" ? null : Number(value)) : value.trim() === "" ? null : value;
    setData({
      ...data,
      [key]: key === "currency" && typeof v === "string" ? v.toUpperCase() : v,
      dateAmbiguous: key === "invoiceDate" ? false : data.dateAmbiguous,
      confidence: { ...data.confidence, [key]: "high" }, // a clerk typed it
    });
  }

  function approve() {
    if (!data) return;
    const next: LedgerEntry[] = [
      ...ledger,
      {
        vendor: data.vendorName ?? "",
        invoiceNumber: data.invoiceNumber ?? "",
        total: data.total,
        invoiceDate: data.invoiceDate,
        approvedAt: new Date().toISOString(),
      },
    ];
    setLedger(next);
    saveLedger(next);
    setMessage(`Approved invoice ${data.invoiceNumber ?? "(no number)"} from ${data.vendorName ?? "unknown vendor"}.`);
    reset();
  }

  const canApprove = status === "ready" || (status === "review" && confirmed);

  return (
    <main className="wrap">
      <h1>Invoice check</h1>
      <p className="sub">
        Upload a supplier invoice. The AI reads it; fixed rules then check the maths, dates and duplicates. Anything the rules
        cannot confirm is marked for a person to look at.
      </p>

      {message && <div className="banner ready">{message}</div>}

      {!file && (
        <label className="drop">
          <input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={(e) => onPick(e.target.files?.[0] ?? null)} />
          <strong>Choose an invoice to check</strong>
          <div className="hint">PDF, PNG, JPG or WebP, up to 4 MB</div>
        </label>
      )}

      {loading && <div className="panel" role="status">Reading the invoice…</div>}
      {error && (
        <div className="panel">
          <p className="err" role="alert">{error}</p>
          <button className="btn secondary" onClick={reset}>Try another file</button>
        </div>
      )}

      {data && file && (
        <div className="grid">
          <div className="panel">
            <h2>Original: {file.name}</h2>
            {file.type === "application/pdf"
              ? <iframe className="preview" src={previewUrl ?? undefined} title="Uploaded invoice" />
              : /* eslint-disable-next-line @next/next/no-img-element */ <img className="preview" src={previewUrl ?? undefined} alt="Uploaded invoice" />}
          </div>

          <div>
            <div className={`banner ${status}`} role="status">
              {status === "ready" && "Safe to approve"}
              {status === "review" && "Needs a human look"}
              {status === "blocked" && "Do not approve"}
              <small>
                {status === "ready" && "All checks passed and the key fields were clearly legible. Still compare the total with the original."}
                {status === "review" && `${needsLook} thing${needsLook === 1 ? "" : "s"} to check below. Fix the fields or confirm they match the original.`}
                {status === "blocked" && "This looks like a duplicate, or is not a normal invoice. Escalate it instead of paying."}
              </small>
            </div>

            {sorted.length > 0 && (
              <div className="panel">
                <h2>Checks</h2>
                <ul className="checks">
                  {sorted.map((c) => (
                    <li key={c.id}>
                      <span className={`tag ${c.severity}`}>{c.severity === "block" ? "Stop" : c.severity === "review" ? "Check" : "Note"}</span>
                      <span>{c.message}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="panel">
              <h2>Extracted fields (editable)</h2>
              <div className="fields">
                {FIELDS.map((f) => {
                  const value = data[f.key];
                  const conf = data.confidence[f.key];
                  return (
                    <FieldRow key={f.key} label={f.label} id={f.key}>
                      <input
                        id={f.key}
                        type={f.type}
                        step={f.type === "number" ? "0.01" : undefined}
                        className={flagged.has(f.key) ? "flag" : ""}
                        value={value === null ? "" : String(value)}
                        onChange={(e) => setField(f.key, f.type, e.target.value)}
                      />
                      <span className={`conf ${conf ?? "low"}`}>{conf ? `${conf} confidence` : ""}</span>
                    </FieldRow>
                  );
                })}
              </div>
            </div>

            <div className="panel">
              <h2>Line items</h2>
              <div style={{ overflowX: "auto" }}>
                <table>
                  <thead>
                    <tr><th>Description</th><th className="n">Qty</th><th className="n">Unit price</th><th className="n">Amount</th></tr>
                  </thead>
                  <tbody>
                    {data.lineItems.length === 0 && <tr><td colSpan={4}>No line items found.</td></tr>}
                    {data.lineItems.map((li, i) => (
                      <tr key={i}>
                        <td>{li.description || "—"}</td>
                        <td className="n">{li.quantity ?? "—"}</td>
                        <td className="n">{money(li.unitPrice)}</td>
                        <td className="n">{money(li.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {status === "review" && (
              <label className="confirm">
                <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                <span>I have compared the flagged items with the original document and they are correct.</span>
              </label>
            )}
            <div className="row">
              <button className="btn good" disabled={!canApprove} onClick={approve}>
                {status === "review" ? "Approve after review" : "Approve"}
              </button>
              <button className="btn secondary" onClick={reset}>Reject / start again</button>
            </div>
          </div>
        </div>
      )}

      <div className="panel" style={{ marginTop: 24 }}>
        <h2>Approved in this browser ({ledger.length})</h2>
        <p className="hint">Used to catch duplicates. A real deployment would check the council's payment system instead.</p>
        {ledger.length > 0 && (
          <>
            <ul>
              {ledger.map((e, i) => (
                <li key={i}>{e.vendor} · {e.invoiceNumber} · {money(e.total)} · {e.approvedAt.slice(0, 10)}</li>
              ))}
            </ul>
            <button className="btn secondary" onClick={() => { setLedger([]); saveLedger([]); }}>Clear list</button>
          </>
        )}
      </div>
    </main>
  );
}

function FieldRow({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return (
    <>
      <label htmlFor={id}>{label}</label>
      {children}
    </>
  );
}
