<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep company posting defaults and report account references in `src/lib/accounting-rules.ts`; reports derive tax figures from stored invoices, not account names or balances, because invoice data retains tax rates and partner details.
- Keep VAT calendar boundaries and period navigation in `src/lib/vat-period.ts`; update each period atomically and use the same bounds for queries and exports to prevent partial-quarter or stale exports.
- Use the period-bound, latest-request-only loader in `src/lib/vat-report-state.ts` and `src/lib/use-vat-report.ts` for VAT returns and control statements; invalidate reports before changing inputs and block outputs until successful current-period reads to prevent mislabeled exports.
- Keep year-specific payroll parameters and pure calculations in `src/lib/payroll.ts`, separate from the payroll screen; this makes rounding, contribution caps and eligibility rules independently testable without creating accounting entries.
- Keep annual personal and corporate income tax parameters and pure calculations in `src/lib/income-tax.ts`; separate taxpayer forms and clear stale reports on type/year/input changes so exports contain only the current orientational calculation, never an official filing.
- Store each payout in `employee_payments` (many per employee) and read it on both the employee page and payroll overview; `employees` holds personal data and a default salary only, its salary/date/status columns are deprecated; keep the calculator a separate what-if tool so trying a salary never creates an employee record.
