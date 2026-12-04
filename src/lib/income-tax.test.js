import { describe, expect, test } from "bun:test";
import { calculateCorporateTax, calculateIncomeTax, incomeTaxExportName, incomeTaxPeriodInfo, shiftIncomeTaxYear, summarizeIncomeTaxInvoices } from "./income-tax";

const base = {
  businessRevenue: 0,
  businessExpenses: 0,
  employmentBase: 0,
  otherBase: 0,
  deductions: 0,
  taxpayerCredit: false,
  otherCredits: 0,
  children: 0,
  bonusEligible: false,
  paidAdvances: 0,
};

const corporate = { accountingProfit: 0, increasingAdjustments: 0, decreasingAdjustments: 0, deductions: 0, taxCredits: 0, paidAdvances: 0 };

describe("Czech standard corporate income tax 2026", () => {
  test("s.r.o. pays 21 percent, not the personal 15 percent or taxpayer credit", () => {
    expect(calculateCorporateTax({ ...corporate, accountingProfit: 300000 })).toMatchObject({ taxBase: 300000, taxBeforeCredits: 63000, amountToPay: 63000 });
    expect(calculateIncomeTax({ ...base, businessRevenue: 300000, taxpayerCredit: true }).amountToPay).toBe(14160);
  });
  test("tax base rounds down to whole thousands after adjustments and deductions", () => {
    expect(calculateCorporateTax({ ...corporate, accountingProfit: 500999, increasingAdjustments: 30000, decreasingAdjustments: 10000, deductions: 20000 })).toMatchObject({ adjustedProfit: 520999, taxBase: 500000, taxBeforeCredits: 105000 });
  });
  test("loss is reported, never taxed or turned into a bonus", () => {
    expect(calculateCorporateTax({ ...corporate, accountingProfit: -50000, paidAdvances: 10000 })).toMatchObject({ taxLoss: 50000, taxBase: 0, taxAfterCredits: 0, overpayment: 10000 });
  });
  test("deductions cannot exceed the positive base", () => {
    expect(calculateCorporateTax({ ...corporate, accountingProfit: 10000, deductions: 20000 })).toMatchObject({ deductionsApplied: 10000, taxBase: 0 });
  });
  test("corporate credits cannot make tax negative", () => {
    expect(calculateCorporateTax({ ...corporate, accountingProfit: 10000, taxCredits: 5000 })).toMatchObject({ taxCreditsApplied: 2100, taxAfterCredits: 0 });
  });
  test("advances reduce the balance and may yield overpayment", () => {
    expect(calculateCorporateTax({ ...corporate, accountingProfit: 300000, taxCredits: 3000, paidAdvances: 65000 })).toMatchObject({ taxAfterCredits: 60000, balance: -5000, overpayment: 5000 });
  });
  test("nonfinite amounts and negative adjustments are rejected", () => {
    expect(() => calculateCorporateTax({ ...corporate, accountingProfit: NaN })).toThrow();
    for (const key of ["increasingAdjustments", "decreasingAdjustments", "deductions", "taxCredits", "paidAdvances"]) {
      expect(() => calculateCorporateTax({ ...corporate, [key]: -1 })).toThrow();
    }
  });
  test("corporate export names distinguish taxpayer type and preserve selected year", () => {
    expect(incomeTaxExportName(2026, "pdf", "po")).toBe("dan-z-prijmu-po-2026.pdf");
    expect(incomeTaxExportName(2026, "xlsx", "po")).toBe("dan-z-prijmu-po-2026.xlsx");
    expect(() => incomeTaxExportName(2027, "pdf", "po")).toThrow();
  });
});

describe("Czech annual personal income tax 2026", () => {
  test("300,000 business base with taxpayer credit leaves 14,160 to pay", () => {
    expect(calculateIncomeTax({ ...base, businessRevenue: 500000, businessExpenses: 200000, taxpayerCredit: true })).toMatchObject({
      businessBase: 300000,
      taxBase: 300000,
      taxBeforeCredits: 45000,
      taxpayerCreditApplied: 30840,
      taxAfterCredits: 14160,
      amountToPay: 14160,
    });
  });

  test("23 percent applies only above the annual 1,762,812 threshold", () => {
    expect(calculateIncomeTax({ ...base, employmentBase: 2000000 })).toMatchObject({ taxBase: 2000000, taxBeforeCredits: 318976 });
  });

  test("deductions reduce the base, which rounds down to whole hundreds", () => {
    expect(calculateIncomeTax({ ...base, businessRevenue: 1000000, deductions: 50 })).toMatchObject({ deductionsApplied: 50, taxBase: 999900 });
  });

  test("deductions cannot exceed the positive tax base", () => {
    expect(calculateIncomeTax({ ...base, businessRevenue: 10000, deductions: 20000 })).toMatchObject({ deductionsApplied: 10000, taxBase: 0 });
  });

  test("a business loss gives zero current business base and is reported separately", () => {
    expect(calculateIncomeTax({ ...base, businessRevenue: 100000, businessExpenses: 150000 })).toMatchObject({ businessBase: 0, businessLoss: 50000, taxAfterCredits: 0 });
  });

  test("taxpayer and other credits cannot make the tax negative", () => {
    expect(calculateIncomeTax({ ...base, businessRevenue: 200000, taxpayerCredit: true, otherCredits: 50000 })).toMatchObject({
      taxpayerCreditApplied: 30000,
      otherCreditsApplied: 0,
      taxAfterCredits: 0,
    });
  });

  test("three children give a 65,364 annual credit and eligible bonus", () => {
    expect(calculateIncomeTax({ ...base, businessRevenue: 100000, taxpayerCredit: true, children: 3, bonusEligible: true })).toMatchObject({
      taxBeforeCredits: 15000,
      childCredit: 65364,
      childCreditApplied: 0,
      bonus: 65364,
      overpayment: 65364,
    });
  });

  test("without bonus eligibility unused child credit is not paid out", () => {
    expect(calculateIncomeTax({ ...base, businessRevenue: 100000, taxpayerCredit: true, children: 1, bonusEligible: false })).toMatchObject({ bonus: 0, balance: 0 });
  });

  test("paid advances reduce the payment and can produce an overpayment", () => {
    expect(calculateIncomeTax({ ...base, businessRevenue: 200000, paidAdvances: 35000 })).toMatchObject({ taxAfterCredits: 30000, balance: -5000, overpayment: 5000 });
  });

  test("negative amounts, non-finite amounts and fractional children are rejected", () => {
    expect(() => calculateIncomeTax({ ...base, businessRevenue: -1 })).toThrow("nezáporné");
    expect(() => calculateIncomeTax({ ...base, paidAdvances: Infinity })).toThrow();
    expect(() => calculateIncomeTax({ ...base, children: 1.5 })).toThrow("celé číslo");
  });
});

describe("Invoice basis shared with the VAT return", () => {
  test("annual revenue and expenses exclude VAT and the VAT balance stays separate", () => {
    expect(summarizeIncomeTaxInvoices([
      { subtotal: 10000, invoice_items: [{ quantity: 2, unit_price: 5000, vat_rate: 21 }] },
      { subtotal: 1000, invoice_items: [{ quantity: 1, unit_price: 1000, vat_rate: 0 }] },
    ], [
      { subtotal: 2000, vat_rate: 21, vat_amount: 420 },
      { subtotal: 1000, vat_rate: 12, vat_amount: 120 },
    ])).toEqual({
      issuedCount: 2,
      receivedCount: 2,
      businessRevenue: 11000,
      businessExpenses: 3000,
      outputVat: 2100,
      inputVat: 540,
      vatBalance: 1560,
      vatToPay: 1560,
      vatExcessDeduction: 0,
    });
  });

  test("a larger deductible input VAT becomes an excess deduction, not negative income tax", () => {
    expect(summarizeIncomeTaxInvoices([], [
      { subtotal: 5000, vat_rate: 21, vat_amount: 1050 },
    ])).toMatchObject({ businessRevenue: 0, businessExpenses: 5000, vatBalance: -1050, vatToPay: 0, vatExcessDeduction: 1050 });
  });
});

describe("Income tax period and exports", () => {
  test("2026 covers the whole calendar year", () => {
    expect(incomeTaxPeriodInfo(2026)).toEqual({ year: 2026, from: "2026-01-01", to: "2026-12-31", label: "Rok 2026", supported: true });
  });

  test("year navigation moves exactly one year", () => {
    expect(shiftIncomeTaxYear(2026, -1)).toBe(2025);
    expect(shiftIncomeTaxYear(2026, 1)).toBe(2027);
  });

  test("export names identify the selected year and unsupported years are rejected", () => {
    expect(incomeTaxExportName(2026, "pdf")).toBe("dan-z-prijmu-fo-2026.pdf");
    expect(incomeTaxExportName(2026, "xlsx")).toBe("dan-z-prijmu-fo-2026.xlsx");
    expect(() => incomeTaxExportName(2027, "pdf")).toThrow("pouze pro rok 2026");
  });
});
