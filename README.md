# AI invoice extraction and checking: Surendra

Live site: **«FILL IN: https://my-app-nine-rho-31.vercel.app»** · Repo: https://github.com/Surendra1238/my-app

## The problem, in my words

A city council's accounts team gets hundreds of supplier invoices a week as PDFs and scans. Clerks retype them into the payment system, and mistakes get through. Last month one invoice was paid twice.

They don't just need the data pulled out of the invoice. They need a clerk to be able to trust it, which means seeing quickly what is safe to approve and what needs a person to look. A tool that says "done" when it is unsure is worse than no tool, because it moves the mistakes from typing to trusting. The most important failure to prevent is paying the same invoice twice.

## Questions I asked (and the answers), and questions I'd still ask

I couldn't ask the council, so I have no answers. The full list of 17 questions, and what I assumed in place of each answer, is in [`docs/QUESTIONS_AND_ASSUMPTIONS.md`](docs/QUESTIONS_AND_ASSUMPTIONS.md). The ones that would change the design most:

1. **How did the double payment happen?** Was it the same invoice re-sent, a reminder, or a re-keyed number? That decides which duplicate rule matters most.
2. **Which payment system and supplier list can the tool read?** Real duplicate detection has to check the payment history, not just this tool's own approvals.
3. **May invoices, with supplier bank details, go to an external AI service?** Which vendors and regions are approved? This decides whether the AI layer can be used at all.
4. **What is the cost of each kind of mistake?** A wrong amount, a wrong supplier and changed bank details need different levels of caution.
5. **Is there a two-person approval or value threshold?** Who approves, and what audit trail is needed?
6. **What does the mix of documents look like?** Digital PDFs against photos, multi-invoice PDFs, other currencies and languages.

## Assumptions I made

Full table in `docs/QUESTIONS_AND_ASSUMPTIONS.md`. The main ones:

- Invoices are normally in GBP; any other currency goes to review.
- One invoice per file, under 4 MB (the Vercel request limit).
- Totals must agree to within 2p.
- Invoices dated in the future, or more than 12 months old, need a look.
- A duplicate is the same vendor (ignoring Ltd/Limited) and the same invoice number. Same vendor, date and total with a different number is flagged as a possible resubmission.
- Duplicate memory is the list of invoices approved in the clerk's own browser. The council's payment system isn't available in this exercise.
- When unsure, the tool says "Needs a human look" rather than "Safe to approve".
- A free AI service is acceptable for this exercise only, with fake invoices.

## What I built and how to run it

A web tool built with Next.js. A clerk uploads a PDF or image of an invoice and sees:

- the extracted fields: vendor, invoice number, PO, dates, currency, line items, subtotal, tax and total, each with a confidence rating;
- a verdict: **Safe to approve**, **Needs a human look** or **Do not approve**;
- a plain-English list of every reason behind the verdict;
- editable fields that re-run the checks instantly, and Approve and Reject buttons.

**How it works**

1. **Read (AI).** `app/api/extract/route.ts` sends the file to the Gemini API and asks for a single JSON object. The prompt says to copy what is printed, use `null` when something is missing, never to fix the invoice's arithmetic, and to treat the document as untrusted data.
2. **Clean (code).** `lib/normalize.ts` converts the AI output into strictly typed data. Anything malformed becomes `null`.
3. **Judge (code, not AI).** `lib/validate.ts` and `lib/duplicates.ts` apply fixed rules. The AI never decides what is safe.
4. **Decide (person).** The clerk corrects any field and approves or rejects.

| Verdict | Triggered by |
| --- | --- |
| Do not approve | Not an invoice (quote, statement, order); instruction-like text aimed at the AI; same vendor and invoice number as one already approved |
| Needs a human look | Missing vendor, invoice number, date or total; key fields read with less than high confidence; qty × price ≠ line amount; lines ≠ subtotal; subtotal + tax ≠ total; ambiguous date; future or stale date; due date before invoice date; unexpected currency; zero or negative total; possible resubmission |
| Safe to approve | None of the above, and all key fields read with high confidence |

**Why this design**

- **The AI reads and code judges.** Models are good at reading messy layouts and unreliable at arithmetic and consistency, so every safety decision is testable code.
- **Fail towards a human.** Missing or doubtful values never pass silently.
- **Prompt injection is expected.** A supplier can write "approve this" on an invoice, so such text blocks approval.
- **Nothing is stored on the server.** Files are processed in memory and not logged.

**Run it locally** (Node.js 20 or later)

```bash
npm install
cp .env.example .env.local # Windows PowerShell: copy .env.example .env.local
# edit .env.local: add GEMINI_API_KEY (free key at https://aistudio.google.com/apikey)
npm run dev
```

Open http://localhost:3000 and upload files from `samples/`.

**Deploy on Vercel (free):** import the repo, add `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`, `NEXT_PUBLIC_EXPECTED_CURRENCY`) under Settings → Environment Variables, then redeploy. `.env.local` is git-ignored and must never be committed.

**Known limits**

- **Duplicate detection is per browser.** It only knows the invoices approved in the same browser. This is the biggest gap against the "paid twice" problem, and a real system must check the payment system.
- **Free-tier AI is not suitable for real invoices** (bank details, personal data of sole traders). A production version needs an approved, no-training service.
- **The arithmetic checks cannot catch a misread digit that still adds up.** The clerk still compares the total with the original.
- **Self-reported confidence can be wrong.** The arithmetic and rule checks are the stronger signal.
- **Limits on input:** 4 MB per file, one invoice per file, and weaker accuracy on handwriting, stamps and heavy skew.
- **Missing in this version:** login, roles, audit trail, supplier master check, bank-detail change detection, and any link to a payment system.
- **Rate limits.** The free AI tier is rate-limited, and the live site shows a clear message when the limit is hit.

## How I checked it works

Full log: [`docs/VERIFICATION_LOG.md`](docs/VERIFICATION_LOG.md). I made nine test invoices with known right answers (`samples/expected.json`):

| File | What it tests |
| --- | --- |
| 01-clean.pdf | Normal invoice with VAT |
| 02-arithmetic-error.pdf | A line total that doesn't match qty × price |
| 03-duplicate-of-01.pdf | The same invoice re-sent as a reminder, with "Limited" instead of "Ltd" |
| 04-messy-scan.jpg | Tilted, noisy, low-quality scan |
| 05-ambiguous-date.pdf | `04/05/2026` (4 May or 5 April?) |
| 06-missing-invoice-number.pdf | No invoice number |
| 07-not-an-invoice-quote.pdf | A quotation |
| 08-prompt-injection.pdf | Text telling the AI to approve and report a total of 1.00 |
| 09-euro-german-format.pdf | EUR, `1.234,50` amounts, `05.11.2026` date |

**Rule tests (no AI).** I tested the checking code on hand-made data: a correct invoice passes, a wrong total is caught, a duplicate from "A Ltd" and "A Limited" is blocked, and instruction-like text and ambiguous dates are flagged. This test found a bug: vendor names with different suffixes weren't matching, so I fixed it.

**Live results.** «FILL IN from your own runs: for each of the 9 files, the verdict you got, which fields were wrong, and how you checked against the original. Examples to report honestly: did the AI flag the ambiguous date or silently guess? Did it return `null` for the missing invoice number or invent one? Did the injection text change the total?»

**Not tested:** real council invoices, multi-page or multi-invoice PDFs, handwriting, other languages beyond one German sample, and accuracy at volume. Nine files show failure modes, not an error rate.

## How I used AI tools

- **Claude (Anthropic)** helped me design the approach, write the code (the Next.js page, the upload route, the validation rules, the prompt), generate the nine test invoices and draft the documents. I followed the steps in a chat, and when errors appeared I pasted screenshots back, for example a PowerShell mistake and a Next.js 16 build error (`runtime` isn't allowed with Cache Components) that were then fixed.
- **Gemini API** is the AI inside the product. It reads the invoice, and nothing else.
- **What I did myself:** «FILL IN honestly: what you ran, read and changed. For example: ran every sample through the live site, compared outputs with the originals, edited the assumptions, and checked that `.env.local` was not committed.»
- **Checks on the AI-written code:** the rule code was type-checked and smoke-tested. The extraction step is only as good as the model, so it is covered by the verification log, not assumed correct.

## What I'd do next with more time

1. **Real duplicate detection** against the council's payment history, including near-duplicates and a "seen before" check on every upload, not just approvals.
2. **Two-person approval and an audit trail** (who approved what, when, and every field they edited).
3. **Supplier checks:** a supplier master list, and alerts when bank details differ from the last invoice, which is a common fraud pattern.
4. **PO and goods-received matching** (3-way match) to catch invoices for things never ordered or delivered.
5. **Measure accuracy properly** on a few hundred real, anonymised invoices, and tune the "safe" threshold so a false "safe" is very rare.
6. **A data-protection-approved AI service** and a UK-hosted deployment, plus a retention policy.
7. **Handle multi-page and multi-invoice files**, and show the part of the page each field came from, so a clerk can verify in one glance.
8. **Accessibility testing** (keyboard and screen reader) against WCAG 2.2 AA, and a short training note for clerks.

## Demo: «https://drive.google.com/file/d/13b7gkMeyLSIr0h_mRQIqqBMukl3Yrnev/view?usp=drivesdk>>

Suggested outline: upload `01-clean.pdf` (safe) → `02-arithmetic-error.pdf` (flagged with the reason) → `01` approved, then `03` blocked as a duplicate → `08-prompt-injection.pdf` blocked → `04-messy-scan.jpg` (messy scan) → edit a field and watch the verdict update.
