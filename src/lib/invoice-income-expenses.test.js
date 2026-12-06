import { describe, expect, test } from "bun:test";
import { summarizeInvoiceIncomeExpenses } from "./invoice-utils";

describe("Přehled příjmů a výdajů z faktur", () => {
  test("sečte vydané a přijaté faktury bez DPH, DPH i celkem", () => {
    const result = summarizeInvoiceIncomeExpenses(
      [
        { invoice_items: [{ quantity: 1, unit_price: 10000, vat_rate: 21 }] },
        { invoice_items: [{ quantity: 2, unit_price: 600, vat_rate: 12 }] },
        { invoice_items: [{ quantity: 1, unit_price: 500, vat_rate: 0 }] },
      ],
      [{ subtotal: 5000, vat_amount: 1050, total: 6050 }],
    );

    expect(result).toEqual({
      incomeBase: 11700,
      incomeVat: 2244,
      incomeTotal: 13944,
      expenseBase: 5000,
      expenseVat: 1050,
      expenseTotal: 6050,
      difference: 6700,
      vatBalance: 1194,
    });
  });

  test("počítá DPH z daně na výstupu a odpočtu, nikoli z rozdílu příjmů a výdajů", () => {
    const result = summarizeInvoiceIncomeExpenses(
      [{ invoice_items: [{ quantity: 1, unit_price: 10000, vat_rate: 21 }] }],
      [{ subtotal: 9000, vat_amount: 1080, total: 10080 }],
    );

    expect(result.difference).toBe(1000);
    expect(result.vatBalance).toBe(1020);
  });
});
