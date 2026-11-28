import { describe, expect, test } from "bun:test";
import { calculatePayroll, payrollExportName, payrollPeriodInfo, shiftPayrollPeriod } from "./payroll";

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