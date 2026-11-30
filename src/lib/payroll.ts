// Standard insured employment, full calendar month, Czech Republic, 2026.
// Sources: https://www.accord.cz/parametry-pro-mzdy-2026
// https://www.vzp.cz/platci/informace/zamestnavatel/vymerovaci-zaklad-a-vypocet-pojistneho/vypocet-pojistneho
export const PAYROLL_2026 = {
  minimumWage: 22400,
  socialCap: 2350416,
  higherTaxThreshold: 146901,
  taxpayerCredit: 2570,
  childCredits: [1267, 1860, 2320],
} as const;

export const PAYROLL_MONTHS = ["Leden", "Únor", "Březen", "Duben", "Květen", "Červen", "Červenec", "Srpen", "Září", "Říjen", "Listopad", "Prosinec"] as const;

export type PayrollPeriod = { year: number; month: number };

export const PAYROLL_STATUS_LABELS = { pripravena: "Připravená", schvalena: "Schválena", vyplacena: "Vyplacena" } as const;
export type PayrollStatus = keyof typeof PAYROLL_STATUS_LABELS;

export function payrollPeriodInfo(period: PayrollPeriod) {
  if (!Number.isInteger(period.year) || period.year < 1 || period.year > 9999 || !Number.isInteger(period.month) || period.month < 1 || period.month > 12) {
    throw new Error("Neplatný rok nebo měsíc výpočtu mzdy.");
  }
  const lastDay = new Date(0);
  lastDay.setUTCFullYear(period.year, period.month, 0);
  const month = String(period.month).padStart(2, "0");
  return {
    from: `${String(period.year).padStart(4, "0")}-${month}-01`,
    to: lastDay.toISOString().slice(0, 10),
    label: `${PAYROLL_MONTHS[period.month - 1]} ${period.year}`,
    supported: period.year === 2026,
  };
}

export function shiftPayrollPeriod(period: PayrollPeriod, delta: -1 | 1): PayrollPeriod {
  payrollPeriodInfo(period);
  const absoluteMonth = period.year * 12 + period.month - 1 + delta;
  const year = Math.floor(absoluteMonth / 12);
  if (year < 1 || year > 9999) throw new Error("Období je mimo podporovaný rozsah kalendáře.");
  return { year, month: ((absoluteMonth % 12) + 12) % 12 + 1 };
}

export function isSalaryInPeriod(salaryDate: string, period: PayrollPeriod) {
  const { from, to } = payrollPeriodInfo(period);
  return /^\d{4}-\d{2}-\d{2}$/.test(salaryDate) && salaryDate >= from && salaryDate <= to;
}

export function payrollExportName(period: PayrollPeriod, extension: "pdf" | "xlsx") {
  if (!payrollPeriodInfo(period).supported) throw new Error("Export mzdy je dostupný pouze pro rok 2026.");
  return `mzda-${period.year}-${String(period.month).padStart(2, "0")}.${extension}`;
}

export type PayrollInput = {
  gross: number;
  declaration: boolean;
  children: number;
  exemptHealthMinimum: boolean;
  priorSocialBase: number;
};

const up = (n: number) => Math.ceil(Math.round(n * 1000000) / 1000000);

export function calculatePayroll(input: PayrollInput) {
  if (![input.gross, input.priorSocialBase, input.children].every(Number.isFinite) ||
    input.gross <= 0 || input.priorSocialBase < 0 || input.children < 0 ||
    !Number.isInteger(input.children) || input.children > 20) {
    throw new Error("Zadejte kladnou hrubou mzdu, nezáporný předchozí základ a celý počet dětí od 0 do 20.");
  }
  const gross = Math.round(input.gross * 100) / 100;
  const socialBase = Math.min(gross, Math.max(0, PAYROLL_2026.socialCap - input.priorSocialBase));
  const employeeSocial = up(socialBase * 0.071);
  const employerSocial = up(socialBase * 0.248);
  const healthTotal = up(gross * 0.135);
  const employeeHealthBase = up(healthTotal / 3);
  const employerHealth = healthTotal - employeeHealthBase;
  const healthTopUp = input.exemptHealthMinimum ? 0 : Math.max(0, up(PAYROLL_2026.minimumWage * 0.135) - healthTotal);
  const employeeHealth = employeeHealthBase + healthTopUp;
  const taxBase = up(gross / 100) * 100;
  const taxBeforeCredits = up(Math.min(taxBase, PAYROLL_2026.higherTaxThreshold) * 0.15 + Math.max(0, taxBase - PAYROLL_2026.higherTaxThreshold) * 0.23);
  const taxpayerCredit = input.declaration ? Math.min(taxBeforeCredits, PAYROLL_2026.taxpayerCredit) : 0;
  const childCredit = input.declaration ?
    (input.children >= 1 ? 1267 : 0) + (input.children >= 2 ? 1860 : 0) + Math.max(0, input.children - 2) * 2320 : 0;
  const remainingTax = taxBeforeCredits - taxpayerCredit;
  const tax = Math.max(0, remainingTax - childCredit);
  const possibleBonus = Math.max(0, childCredit - remainingTax);
  const bonus = gross >= PAYROLL_2026.minimumWage / 2 && possibleBonus >= 50 ? possibleBonus : 0;
  const net = Math.round((gross - employeeSocial - employeeHealth - tax + bonus) * 100) / 100;
  const employerCost = Math.round((gross + employerSocial + employerHealth) * 100) / 100;
  return { gross, socialBase, employeeSocial, employerSocial, employeeHealth, employerHealth, healthTopUp, taxBase, taxBeforeCredits, taxpayerCredit, childCredit, tax, bonus, net, employerCost };
}
export type PayrollPaymentLike = { gross_salary: number | string; salary_date: string };

/** Součty hrubých mezd po měsících zvoleného roku (index 0 = leden). */
export function monthlyGrossTotals(payments: PayrollPaymentLike[], year: number) {
  const totals = Array.from({ length: 12 }, () => 0);
  for (const payment of payments) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(payment.salary_date) || Number(payment.salary_date.slice(0, 4)) !== year) continue;
    const month = Number(payment.salary_date.slice(5, 7)) - 1;
    totals[month] = Math.round(((totals[month] ?? 0) + Number(payment.gross_salary)) * 100) / 100;
  }
  return totals;
}

/** Meziroční srovnání: celkem v roce, předchozím roce a změna v % (null bez základu). */
export function yearOverYear(payments: PayrollPaymentLike[], year: number) {
  const sum = (values: number[]) => Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100;
  const current = sum(monthlyGrossTotals(payments, year));
  const previous = sum(monthlyGrossTotals(payments, year - 1));
  const changePercent = previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null;
  return { current, previous, changePercent };
}
