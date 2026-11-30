import { describe, expect, test } from "bun:test";
import { calculatePayroll, isSalaryInPeriod, payrollExportName, payrollPeriodInfo, shiftPayrollPeriod } from "./payroll";

const base = { gross: 40000, declaration: true, children: 0, exemptHealthMinimum: false, priorSocialBase: 0 };

describe("Czech monthly payroll 2026", () => {
  test("standard salary 40,000 gives net 31,930 and cost 53,520", () => {
    expect(calculatePayroll(base)).toMatchObject({ employeeSocial: 2840, employeeHealth: 1800, tax: 3430, net: 31930, employerSocial: 9920, employerHealth: 3600, employerCost: 53520 });
  });
  test("no signed declaration means no taxpayer or child credits", () => {
    expect(calculatePayroll({ ...base, declaration: false, children: 3 })).toMatchObject({ taxpayerCredit: 0, childCredit: 0, bonus: 0, tax: 6000, net: 29360 });
  });
  test("three children give 5,447 credit and a 2,017 bonus", () => {
    expect(calculatePayroll({ ...base, children: 3 })).toMatchObject({ childCredit: 5447, tax: 0, bonus: 2017, net: 37377 });
  });
  test("health insurance minimum is 22,400 for a full month", () => {
    expect(calculatePayroll({ ...base, gross: 20000 })).toMatchObject({ healthTopUp: 324, employeeHealth: 1224, net: 16926 });
    expect(calculatePayroll({ ...base, gross: 20000, exemptHealthMinimum: true })).toMatchObject({ healthTopUp: 0, employeeHealth: 900, net: 17250 });
  });
  test("bonus requires at least 11,200 income", () => {
    expect(calculatePayroll({ ...base, gross: 11199, children: 1 })).toMatchObject({ bonus: 0 });
    expect(calculatePayroll({ ...base, gross: 11200, children: 1 })).toMatchObject({ bonus: 1267 });
  });
  test("monthly bonus below 50 is not paid", () => {
    expect(calculatePayroll({ ...base, gross: 25300, children: 1 }).bonus).toBe(0);
    expect(calculatePayroll({ ...base, gross: 25200, children: 1 }).bonus).toBe(57);
  });
  test("higher rate applies only above the 146,901 threshold", () => {
    expect(calculatePayroll({ ...base, gross: 150000 }).taxBeforeCredits).toBe(22748);
  });
  test("social contributions stop at annual 2,350,416 base", () => {
    expect(calculatePayroll({ ...base, priorSocialBase: 2340416 })).toMatchObject({ socialBase: 10000, employeeSocial: 710, employerSocial: 2480 });
    expect(calculatePayroll({ ...base, priorSocialBase: 2350416 })).toMatchObject({ employeeSocial: 0, employerSocial: 0 });
  });
  test("tax basis rounds up to hundreds and health total is conserved", () => {
    const result = calculatePayroll({ ...base, gross: 40001 });
    expect(result.taxBase).toBe(40100);
    expect(result.employeeHealth + result.employerHealth).toBe(5401);
    expect(result.employeeSocial).toBe(2841);
  });
  test("invalid inputs cannot produce a calculation", () => {
    for (const gross of [0, -1, NaN, Infinity]) expect(() => calculatePayroll({ ...base, gross })).toThrow();
    expect(() => calculatePayroll({ ...base, children: 1.5 })).toThrow();
    expect(() => calculatePayroll({ ...base, priorSocialBase: -1 })).toThrow();
  });
});

describe("Payroll period and exports", () => {
  test("February 2026 covers the whole calendar month", () => {
    expect(payrollPeriodInfo({ year: 2026, month: 2 })).toMatchObject({ from: "2026-02-01", to: "2026-02-28", label: "Únor 2026", supported: true });
  });
  test("period navigation crosses the year boundary", () => {
    expect(shiftPayrollPeriod({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftPayrollPeriod({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
  });
  test("payroll overview includes both month boundaries and excludes other months", () => {
    expect(isSalaryInPeriod("2026-02-01", { year: 2026, month: 2 })).toBe(true);
    expect(isSalaryInPeriod("2026-02-28", { year: 2026, month: 2 })).toBe(true);
    expect(isSalaryInPeriod("2026-03-01", { year: 2026, month: 2 })).toBe(false);
  });
  test("export names identify the selected month and unsupported years are rejected", () => {
    expect(payrollExportName({ year: 2026, month: 11 }, "pdf")).toBe("mzda-2026-11.pdf");
    expect(payrollExportName({ year: 2026, month: 2 }, "xlsx")).toBe("mzda-2026-02.xlsx");
    expect(() => payrollExportName({ year: 2027, month: 1 }, "pdf")).toThrow("pouze pro rok 2026");
  });
});
import { monthlyGrossTotals, yearOverYear } from "./payroll";
describe("payment history summaries", () => {
  const payments = [
    { gross_salary: "40000", salary_date: "2026-01-15" },
    { gross_salary: 35000, salary_date: "2026-01-31" },
    { gross_salary: 42000, salary_date: "2026-03-10" },
    { gross_salary: 50000, salary_date: "2025-03-10" },
  ];
  test("sums gross salaries per month of the chosen year only", () => {
    const totals = monthlyGrossTotals(payments, 2026);
    expect(totals[0]).toBe(75000);
    expect(totals[1]).toBe(0);
    expect(totals[2]).toBe(42000);
  });
  test("year over year compares totals and percentage", () => {
    expect(yearOverYear(payments, 2026)).toEqual({ current: 117000, previous: 50000, changePercent: 134 });
    expect(yearOverYear(payments, 2025).changePercent).toBeNull();
  });
});
