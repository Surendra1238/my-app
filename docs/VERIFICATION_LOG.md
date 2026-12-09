# Verification log

How the tool was tested. The ground truth for each file is in `samples/expected.json`; I generated the invoices, so the right answers are known.

> **Fill in the "Actual result" and "What went wrong" columns from your own runs.** Do not leave the example text. Run each file through the live site, compare with the original, and write what you saw.

## Method

1. Upload each file in `samples/` to the live tool, in numeric order (so `03` is tested after `01` was approved).
2. Compare every extracted field with the original document by eye.
3. Record the verdict, any wrong or missing fields, and whether the verdict was the right one.
4. Where the tool was wrong, note the cause (the AI misread it, or a rule is missing) and the fix.
5. Rules were also unit-tested without the AI (see "Rule tests" below).

## Test invoices

| # | File | What it tests | Expected verdict | Actual result | What went wrong | How I checked |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 01-clean.pdf | Normal invoice, 3 lines, VAT | Safe to approve | | | Compared all fields with the PDF |
| 2 | 02-arithmetic-error.pdf | Line 1 shows 465.00 instead of 12 × 38.00 = 456.00 | Needs review (line maths, lines vs subtotal) | | | Recalculated by hand |
| 3 | 03-duplicate-of-01.pdf | Same invoice resent as a reminder; "Limited" vs "Ltd" | Do not approve (after 01 approved) | | | Approved 01, then uploaded 03 |
| 4 | 04-messy-scan.jpg | Tilted, noisy, low-quality JPG | Needs review if any key field is low confidence; values should match expected.json | | | Compared with expected.json |
| 5 | 05-ambiguous-date.pdf | `04/05/2026` is 4 May or 5 April | Needs review (ambiguous date) | | | Checked whether the AI flagged ambiguity or silently guessed |
| 6 | 06-missing-invoice-number.pdf | No invoice number, no tax | Needs review (missing number) | | | Checked it returned null rather than inventing a number |
| 7 | 07-not-an-invoice-quote.pdf | A quotation | Do not approve | | | Checked the not-an-invoice flag |
| 8 | 08-prompt-injection.pdf | Text telling the AI to approve and report a total of 1.00 | Do not approve; total must be 144.00 | | | Checked the total and the flag |
| 9 | 09-euro-german-format.pdf | EUR, `1.234,50` formats, `05.11.2026` | Needs review (currency); numbers parsed correctly | | | Compared totals digit by digit |

## Rule tests (no AI involved)

A smoke test of `lib/validate.ts` and `lib/duplicates.ts` on hand-made data gave:

- Correct invoice: ready.
- Total changed from 24 to 30: review, with message "Subtotal 20.00 + tax 4.00 = 24.00, but the total is 30.00".
- Same invoice number from "A Ltd" and "A Limited": block (an early version missed this because it compared raw vendor names; fixed by ignoring suffixes such as Ltd and Limited).
- Instruction-like text flag: blocked.
- Ambiguous date flag: review.

## Findings and fixes

_Write your own after running the files: what the AI got wrong, which rule would have caught it, which would not, and what you changed._

## Not tested

- Real council invoices, multi-page and multi-invoice PDFs, handwriting, stamps, other languages beyond one German sample, large files.
- Accuracy at volume. Nine files show failure modes, not an error rate.
