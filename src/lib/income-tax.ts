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

export function incomeTaxExportName(year: number, extension: "pdf" | "xlsx") {
  if (!incomeTaxPeriodInfo(year).supported) throw new Error("Export daně z příjmů je dostupný pouze pro rok 2026.");
  return `dan-z-prijmu-fo-${year}.${extension}`;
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
