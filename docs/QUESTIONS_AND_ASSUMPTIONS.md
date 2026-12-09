# Questions and assumptions

Questions I would ask the council, and what I assumed when no answer was available.

## Questions for the accounts team

**Volume and documents**
1. Roughly how many invoices a week, and how many pages is a typical one? Any very large ones?
2. What share are digital PDFs versus scans or photos? Any handwritten or faxed ones?
3. Can one PDF contain several invoices, or an invoice plus a statement?
4. Which currencies and languages appear? Are there credit notes, pro-formas or recurring invoices?

**Data and systems**
5. Which payment/finance system do clerks type into, and which fields does it require?
6. Can the tool read the payment history (for duplicate checks) and the supplier master list through an API or export?
7. Are invoices matched to purchase orders or goods-received notes (2-way / 3-way match)?
8. What are the rounding and VAT rules? Are some suppliers VAT-exempt or reverse-charge?

**Risk and approvals**
9. How did the double payment happen: same invoice re-sent, a re-keyed number, or a reminder? That decides which duplicate rule matters most.
10. What is an acceptable error rate, and which mistakes are most costly (amount, supplier, bank details)?
11. Who may approve, and are there value thresholds that need a second person?
12. Should every approval keep an audit trail (who, when, what they changed)?

**Data protection and procurement**
13. Can invoices (with supplier bank details and personal data of sole traders) be sent to an external AI service? Which regions and vendors are approved? Is a DPIA needed?
14. How long must documents and extracted data be retained, and where?
15. Is there a mandatory hosting platform, accessibility standard (for example WCAG 2.2 AA) or single sign-on?

**Operations**
16. Who maintains the rules after launch, and who sees failures?
17. What does "trusted" mean to a clerk: no checking at all for clean invoices, or a quick glance?

## Assumptions I made

| # | Assumption | Why / effect |
| --- | --- | --- |
| 1 | Invoices are normally in GBP | Anything else is sent for review. Configurable with `NEXT_PUBLIC_EXPECTED_CURRENCY`. |
| 2 | One invoice per file, up to 4 MB | Vercel request limit; larger files get a clear error. |
| 3 | Totals must match to within 2p | Allows rounding on tax lines. |
| 4 | Invoices older than 12 months or dated in the future need a look | Common signs of an error or a re-sent invoice. |
| 5 | Both invoice number and vendor identify a duplicate (vendor suffixes like Ltd/Limited ignored) | Avoids false alarms where different suppliers reuse numbers like "1001". |
| 6 | Same vendor + date + total with a different number is a "possible resubmission" | Catches re-keyed duplicates, flagged for review rather than blocked. |
| 7 | Duplicate memory is the approvals list in the clerk's browser | No access to the payment system in this exercise. This is a demo limit, not a design goal. |
| 8 | Only medium or low confidence in vendor, number, date or total forces a review | Those four fields drive payment and duplicate detection. |
| 9 | A clerk-edited field is treated as verified | A person looked at the original. |
| 10 | A free AI tier is acceptable for this exercise only | Real invoices would need a data-protection-approved service. |
| 11 | Default to caution | When unsure, "needs a human look" is better than a false "safe". |
