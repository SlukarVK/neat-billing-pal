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