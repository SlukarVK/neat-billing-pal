// Orientační roční daň z příjmů fyzických osob, Česká republika, 2026.
// Sazby a roční slevy navazují na parametry použité ve mzdové kalkulačce.
export const INCOME_TAX_2026 = {
  lowerRate: 0.15,
  higherRate: 0.23,
  higherTaxThreshold: 1762812,
  taxpayerCredit: 30840,
  childCredits: [15204, 22320, 27840],
  minimumAnnualIncomeForBonus: 134400,
} as const;

export type IncomeTaxInput = {
  businessRevenue: number;
  businessExpenses: number;
  employmentBase: number;
  otherBase: number;
  deductions: number;
  taxpayerCredit: boolean;
  otherCredits: number;
  children: number;
  bonusEligible: boolean;
  paidAdvances: number;
};

export function incomeTaxPeriodInfo(year: number) {
  if (!Number.isInteger(year) || year < 1 || year > 9999) throw new Error("Neplatný rok daňového přiznání.");
  return {
    year,
    from: `${String(year).padStart(4, "0")}-01-01`,
    to: `${String(year).padStart(4, "0")}-12-31`,
    label: `Rok ${year}`,
    supported: year === 2026,
  };
}

export function shiftIncomeTaxYear(year: number, delta: -1 | 1) {
  incomeTaxPeriodInfo(year);
  const next = year + delta;
  if (next < 1 || next > 9999) throw new Error("Období je mimo podporovaný rozsah kalendáře.");
  return next;
}

export function incomeTaxExportName(year: number, extension: "pdf" | "xlsx", taxpayer: "fo" | "po" = "fo") {
  if (!incomeTaxPeriodInfo(year).supported) throw new Error("Export daně z příjmů je dostupný pouze pro rok 2026.");
  return `dan-z-prijmu-${taxpayer}-${year}.${extension}`;
}

export function calculateIncomeTax(input: IncomeTaxInput) {
  const amounts = [
    input.businessRevenue,
    input.businessExpenses,
    input.employmentBase,
    input.otherBase,
    input.deductions,
    input.otherCredits,
    input.paidAdvances,
  ];
  if (!amounts.every((value) => Number.isFinite(value) && value >= 0)) {
    throw new Error("Zadejte platné nezáporné částky ve všech polích.");
  }
  if (!Number.isInteger(input.children) || input.children < 0 || input.children > 20) {
    throw new Error("Počet uplatňovaných dětí musí být celé číslo od 0 do 20.");
  }

  const businessBase = Math.max(0, input.businessRevenue - input.businessExpenses);
  const businessLoss = Math.max(0, input.businessExpenses - input.businessRevenue);
  const baseBeforeDeductions = businessBase + input.employmentBase + input.otherBase;
  const deductionsApplied = Math.min(input.deductions, baseBeforeDeductions);
  const taxBase = Math.floor(Math.max(0, baseBeforeDeductions - deductionsApplied) / 100) * 100;
  const taxBeforeCredits = Math.ceil(
    Math.min(taxBase, INCOME_TAX_2026.higherTaxThreshold) * INCOME_TAX_2026.lowerRate +
      Math.max(0, taxBase - INCOME_TAX_2026.higherTaxThreshold) * INCOME_TAX_2026.higherRate,
  );

  const taxpayerCreditAvailable = input.taxpayerCredit ? INCOME_TAX_2026.taxpayerCredit : 0;
  const taxpayerCreditApplied = Math.min(taxBeforeCredits, taxpayerCreditAvailable);
  const afterTaxpayer = taxBeforeCredits - taxpayerCreditApplied;
  const otherCreditsApplied = Math.min(afterTaxpayer, input.otherCredits);
  const afterOtherCredits = afterTaxpayer - otherCreditsApplied;
  const childCredit =
    (input.children >= 1 ? INCOME_TAX_2026.childCredits[0] : 0) +
    (input.children >= 2 ? INCOME_TAX_2026.childCredits[1] : 0) +
    Math.max(0, input.children - 2) * INCOME_TAX_2026.childCredits[2];
  const childCreditApplied = Math.min(afterOtherCredits, childCredit);
  const taxAfterCredits = afterOtherCredits - childCreditApplied;
  const bonus = input.bonusEligible ? childCredit - childCreditApplied : 0;
  const balance = taxAfterCredits - bonus - input.paidAdvances;

  return {
    businessBase,
    businessLoss,
    baseBeforeDeductions,
    deductionsApplied,
    taxBase,
    taxBeforeCredits,
    taxpayerCreditApplied,
    otherCreditsApplied,
    childCredit,
    childCreditApplied,
    taxAfterCredits,
    bonus,
    paidAdvances: input.paidAdvances,
    balance,
    amountToPay: Math.max(0, balance),
    overpayment: Math.max(0, -balance),
  };
}

export type IncomeTaxResult = ReturnType<typeof calculateIncomeTax>;

export type IssuedInvoiceTaxBasis = {
  subtotal: number;
  invoice_items: { quantity: number; unit_price: number; vat_rate: number }[];
};

export type ReceivedInvoiceTaxBasis = {
  subtotal: number;
  vat_rate: number;
  vat_amount: number;
};

const roundTaxAmount = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/** Shared annual invoice basis: income and expenses exclude VAT; VAT remains a separate liability. */
export function summarizeIncomeTaxInvoices(
  issued: IssuedInvoiceTaxBasis[],
  received: ReceivedInvoiceTaxBasis[],
) {
  const items = issued.flatMap((invoice) => invoice.invoice_items);
  const amounts = [
    ...issued.map((invoice) => Number(invoice.subtotal)),
    ...received.flatMap((invoice) => [Number(invoice.subtotal), Number(invoice.vat_amount)]),
    ...items.flatMap((item) => [Number(item.quantity), Number(item.unit_price)]),
  ];
  if (!amounts.every((value) => Number.isFinite(value) && value >= 0)) {
    throw new Error("Faktury obsahují neplatnou nebo zápornou částku.");
  }

  const outputVat = roundTaxAmount(items.reduce((sum, item) => {
    const rate = Number(item.vat_rate);
    return rate === 21 || rate === 12
      ? sum + Number(item.quantity) * Number(item.unit_price) * rate / 100
      : sum;
  }, 0));
  const inputVat = roundTaxAmount(received.reduce((sum, invoice) => {
    const rate = Number(invoice.vat_rate);
    return rate === 21 || rate === 12 ? sum + Number(invoice.vat_amount) : sum;
  }, 0));
  const vatBalance = roundTaxAmount(outputVat - inputVat);

  return {
    issuedCount: issued.length,
    receivedCount: received.length,
    businessRevenue: roundTaxAmount(issued.reduce((sum, invoice) => sum + Number(invoice.subtotal), 0)),
    businessExpenses: roundTaxAmount(received.reduce((sum, invoice) => sum + Number(invoice.subtotal), 0)),
    outputVat,
    inputVat,
    vatBalance,
    vatToPay: Math.max(0, vatBalance),
    vatExcessDeduction: Math.max(0, -vatBalance),
  };
}

export type IncomeTaxInvoiceSummary = ReturnType<typeof summarizeIncomeTaxInvoices>;

// Standard Czech corporate income tax, not special investment/pension fund regimes.
// Sources: Financial Administration's DPPO guide and Income Tax Act §21(1).
export const CORPORATE_TAX_2026 = { rate: 0.21, roundingUnit: 1000 } as const;

export type CorporateTaxInput = {
  accountingProfit: number;
  increasingAdjustments: number;
  decreasingAdjustments: number;
  deductions: number;
  taxCredits: number;
  paidAdvances: number;
};

export function calculateCorporateTax(input: CorporateTaxInput) {
  if (!Number.isFinite(input.accountingProfit) ||
    ![input.increasingAdjustments, input.decreasingAdjustments, input.deductions, input.taxCredits, input.paidAdvances]
      .every((value) => Number.isFinite(value) && value >= 0)) {
    throw new Error("Zadejte platné částky; záporný může být pouze výsledek hospodaření.");
  }
  const adjustedProfit = input.accountingProfit + input.increasingAdjustments - input.decreasingAdjustments;
  const taxLoss = Math.max(0, -adjustedProfit);
  const baseBeforeDeductions = Math.max(0, adjustedProfit);
  const deductionsApplied = Math.min(input.deductions, baseBeforeDeductions);
  const taxBase = Math.floor((baseBeforeDeductions - deductionsApplied) / CORPORATE_TAX_2026.roundingUnit) * CORPORATE_TAX_2026.roundingUnit;
  const taxBeforeCredits = Math.round(taxBase * CORPORATE_TAX_2026.rate);
  const taxCreditsApplied = Math.min(input.taxCredits, taxBeforeCredits);
  const taxAfterCredits = taxBeforeCredits - taxCreditsApplied;
  const balance = taxAfterCredits - input.paidAdvances;
  return { adjustedProfit, taxLoss, baseBeforeDeductions, deductionsApplied, taxBase, taxBeforeCredits, taxCreditsApplied,
    taxAfterCredits, paidAdvances: input.paidAdvances, balance, amountToPay: Math.max(0, balance), overpayment: Math.max(0, -balance) };
}

export type CorporateTaxResult = ReturnType<typeof calculateCorporateTax>;
