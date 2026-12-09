# Invoice check

A small web tool for a council accounts team. A clerk uploads a supplier invoice (PDF or image) and sees the extracted fields, plus a clear verdict: **Safe to approve**, **Needs a human look**, or **Do not approve**.

Live site: _add your Vercel URL here_

## How it works

1. **Read (AI).** The upload goes to a serverless route (`app/api/extract/route.ts`), which sends it to the Gemini API and asks for one JSON object: vendor, invoice number, PO, dates, currency, line items, subtotal, tax, total, a confidence rating per field, and notes.
2. **Clean (code).** `lib/normalize.ts` turns the AI output into a strictly typed object. Anything malformed becomes `null`, never a guess.
3. **Judge (code, not AI).** `lib/validate.ts` and `lib/duplicates.ts` apply fixed rules. The AI never decides what is safe.
4. **Decide (person).** The clerk can correct any field (the rules re-run instantly) and approves or rejects.

### Rules that decide the verdict

| Result | Triggered by |
| --- | --- |
| **Do not approve** | Not an invoice (quote, statement, order); text in the document that tries to instruct the AI; same vendor and invoice number as one already approved |
| **Needs a human look** | A required field is missing (vendor, invoice number, date, total); a key field read with less than high confidence; qty × price ≠ line amount; lines ≠ subtotal; subtotal + tax ≠ total; ambiguous date; invoice date in the future or over a year old; due date before invoice date; currency differs from the expected one; zero or negative total; same vendor, date and total as an approved invoice with a different number |
| **Safe to approve** | None of the above, and all key fields read with high confidence |

If a clerk edits a field, its confidence is treated as high (a person typed it), and all checks run again.

## Setup

Requires Node.js 20+.

```bash
npm install
cp .env.example .env.local     # Windows PowerShell: copy .env.example .env.local
# edit .env.local and add GEMINI_API_KEY (free key: https://aistudio.google.com/apikey)
npm run dev
```

Open http://localhost:3000. Upload files from `samples/`.

### Deploy on Vercel (free)

1. Push to GitHub and import the repo in Vercel (framework: Next.js).
2. In **Settings → Environment Variables** add `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`, `NEXT_PUBLIC_EXPECTED_CURRENCY`).
3. Redeploy. Never commit `.env.local` (it is git-ignored).

## Design choices

- **AI reads, code judges.** Language models are good at reading messy layouts and poor at arithmetic and consistency. Reading is the AI's job; every "is this safe" decision is plain, testable code.
- **Fail towards a human.** Missing or doubtful values never pass silently. The default for anything unclear is "Needs a human look".
- **No invented values.** The prompt tells the model to copy what is printed and use `null` otherwise. The model is told not to fix arithmetic, so mistakes on the invoice stay visible.
- **Prompt-injection aware.** The document is treated as untrusted data. The model flags instruction-like text, and the app blocks approval when it is flagged.
- **Editable results with live re-checking.** A wrong read is fixed in seconds, and the verdict updates.
- **Nothing stored on the server.** Files are processed in memory and not logged.

## Assumptions

See `docs/QUESTIONS_AND_ASSUMPTIONS.md`. Main ones: invoices are in GBP, one invoice per file, files under 4 MB, 12 months is the staleness limit, and duplicate memory is per browser.

## Known limits

- **Duplicate detection only knows invoices approved in this browser** (localStorage). A real system must check the payment system and the supplier's full history. This is the biggest gap relative to the "paid twice" problem.
- **Free-tier AI** is rate-limited, and Google may use free-tier data to improve its products. Real invoices contain supplier bank details and must not go through a free tier; use a paid, no-training agreement or a UK/EU-hosted model.
- **4 MB upload limit** (Vercel request limit). Large scans must be compressed.
- **One invoice per file.** Multi-invoice PDFs and long multi-page invoices are not handled specially.
- **No login, audit trail or approval roles.** Approvals are not sent to any finance system.
- **No supplier master check.** The tool cannot tell whether a vendor is genuine or whether bank details changed.
- **AI confidence is self-reported** and can be wrong. The arithmetic checks are the stronger signal.
- **The arithmetic checks cannot catch an error the AI copied consistently** (for example, a misread digit that still adds up). The clerk compares the total with the original.
- **Handwriting, stamps and heavy skew** reduce accuracy.

## Project layout

```
app/page.tsx              upload screen, editable results, verdict, approve/reject
app/api/extract/route.ts  upload handling and Gemini call
lib/prompt.ts             the extraction instructions
lib/normalize.ts          turns AI output into safe typed data
lib/validate.ts           arithmetic, date, currency and quality rules
lib/duplicates.ts         duplicate checks against approved invoices
samples/                  9 test invoices + expected.json (ground truth)
docs/                     questions & assumptions, verification log
```
