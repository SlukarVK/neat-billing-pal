import { useRef, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Calculator, ChevronLeft, ChevronRight, FileDown, FileSpreadsheet, FileText, Landmark, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CorporateTaxCalculator } from "@/components/corporate-tax-calculator";
import { calculateIncomeTax, INCOME_TAX_2026, incomeTaxExportName, incomeTaxPeriodInfo, shiftIncomeTaxYear, summarizeIncomeTaxInvoices, type IncomeTaxInput, type IncomeTaxInvoiceSummary, type IncomeTaxResult } from "@/lib/income-tax";
import { downloadElementAsPdf } from "@/lib/invoice-pdf";
import { formatCurrency, formatDate } from "@/lib/invoice-utils";

type IncomeTaxSearch = { year?: number; taxpayer?: "fo" | "po" };

export const Route = createFileRoute("/dan-z-prijmu")({
  validateSearch: (search: Record<string, unknown>): IncomeTaxSearch => {
    const year = Number(search["year"]);
    const taxpayer = search["taxpayer"];
    return {
      ...(Number.isInteger(year) && year >= 1 && year <= 9999 ? { year } : {}),
      ...(taxpayer === "fo" || taxpayer === "po" ? { taxpayer } : {}),
    };
  },
  head: () => ({
    meta: [
      { title: "Daň z příjmů OSVČ a s.r.o. 2026 — Accountrix" },
      { name: "description", content: "Roční orientační výpočet daně z příjmů OSVČ i s.r.o. s výběrem období, odpočty, zálohami a exporty PDF a Excel." },
      { property: "og:title", content: "Daň z příjmů OSVČ a s.r.o. 2026 — Accountrix" },
      { property: "og:description", content: "Výpočet daně fyzických i právnických osob za rok 2026 s exportem do PDF a Excelu." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: IncomeTaxPage,
});

type FormValues = {
  businessRevenue: string;
  businessExpenses: string;
  employmentBase: string;
  otherBase: string;
  deductions: string;
  otherCredits: string;
  children: string;
  paidAdvances: string;
};

const initialValues: FormValues = {
  businessRevenue: "0",
  businessExpenses: "0",
  employmentBase: "0",
  otherBase: "0",
  deductions: "0",
  otherCredits: "0",
  children: "0",
  paidAdvances: "0",
};

type SubmittedCalculation = { year: number; input: IncomeTaxInput; result: IncomeTaxResult; invoiceSummary: IncomeTaxInvoiceSummary | null };

function IncomeTaxPage() {
  const search = Route.useSearch();
  const [taxpayer, setTaxpayer] = useState<"fo" | "po">(search.taxpayer ?? "fo");
  const [year, setYear] = useState(search.year ?? 2026);
  const [values, setValues] = useState<FormValues>(initialValues);
  const [taxpayerCredit, setTaxpayerCredit] = useState(true);
  const [bonusEligible, setBonusEligible] = useState(false);
  const [calculation, setCalculation] = useState<SubmittedCalculation | null>(null);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState<"pdf" | "xlsx" | null>(null);
  const [invoiceSummary, setInvoiceSummary] = useState<IncomeTaxInvoiceSummary | null>(null);
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [invoiceError, setInvoiceError] = useState("");
  const reportRef = useRef<HTMLElement>(null);
  const period = incomeTaxPeriodInfo(year);

  const clearCalculation = () => setCalculation(null);
  const updateValue = (key: keyof FormValues, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    clearCalculation();
  };
  const changeYear = (nextYear: number) => {
    setYear(nextYear);
    clearCalculation();
    setInvoiceSummary(null);
    setInvoiceError("");
    setError("");
  };

  const loadInvoiceBasis = async () => {
    setInvoiceLoading(true);
    setInvoiceError("");
    clearCalculation();
    try {
      const [issued, received] = await Promise.all([
        supabase.from("invoices").select("subtotal, invoice_items(quantity, unit_price, vat_rate)").gte("taxable_date", period.from).lte("taxable_date", period.to).order("taxable_date"),
        supabase.from("received_invoices").select("subtotal, vat_rate, vat_amount").gte("taxable_date", period.from).lte("taxable_date", period.to).order("taxable_date"),
      ]);
      if (issued.error) throw issued.error;
      if (received.error) throw received.error;
      const summary = summarizeIncomeTaxInvoices(issued.data ?? [], received.data ?? []);
      setInvoiceSummary(summary);
      setValues((current) => ({
        ...current,
        businessRevenue: String(summary.businessRevenue),
        businessExpenses: String(summary.businessExpenses),
      }));
      toast.success(`Načteno ${summary.issuedCount} vydaných a ${summary.receivedCount} přijatých faktur za rok ${year}.`);
    } catch (cause) {
      setInvoiceSummary(null);
      setInvoiceError(cause instanceof Error && !(cause instanceof TypeError) ? cause.message : "Faktury a výsledek DPH se nepodařilo načíst.");
    } finally {
      setInvoiceLoading(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!period.supported) return;
    try {
      const input: IncomeTaxInput = {
        businessRevenue: Number(values.businessRevenue),
        businessExpenses: Number(values.businessExpenses),
        employmentBase: Number(values.employmentBase),
        otherBase: Number(values.otherBase),
        deductions: Number(values.deductions),
        taxpayerCredit,
        otherCredits: Number(values.otherCredits),
        children: Number(values.children),
        bonusEligible,
        paidAdvances: Number(values.paidAdvances),
      };
      const linkedInvoiceSummary = invoiceSummary &&
        input.businessRevenue === invoiceSummary.businessRevenue &&
        input.businessExpenses === invoiceSummary.businessExpenses
        ? invoiceSummary
        : null;
      setCalculation({ year, input, result: calculateIncomeTax(input), invoiceSummary: linkedInvoiceSummary });
      setError("");
    } catch (cause) {
      setCalculation(null);
      setError(cause instanceof Error ? cause.message : "Zkontrolujte zadané údaje.");
    }
  };

  const exportDisabled = !calculation || exporting !== null || invoiceLoading;
  const exportPdf = async () => {
    if (!reportRef.current || !calculation || exportDisabled) return;
    setExporting("pdf");
    try {
      await downloadElementAsPdf(reportRef.current, incomeTaxExportName(calculation.year, "pdf"));
      toast.success("Výpočet daně z příjmů byl uložen jako PDF.");
    } catch {
      toast.error("PDF se nepodařilo vytvořit.");
    } finally {
      setExporting(null);
    }
  };

  const exportXlsx = async () => {
    if (!calculation || exportDisabled) return;
    const current = calculation;
    setExporting("xlsx");
    try {
      const XLSX = await import("xlsx");
      const currentPeriod = incomeTaxPeriodInfo(current.year);
      const { input, result } = current;
      const sheet = XLSX.utils.aoa_to_sheet([
        ["Accountrix — Orientační výpočet daně z příjmů FO"],
        ["Zdaňovací období", currentPeriod.label],
        ["Od", currentPeriod.from],
        ["Do", currentPeriod.to],
        [],
        ["Zadané údaje", "Hodnota"],
        ["Příjmy ze samostatné činnosti (Kč)", input.businessRevenue],
        ["Výdaje ze samostatné činnosti (Kč)", input.businessExpenses],
        ["Základ daně ze zaměstnání (Kč)", input.employmentBase],
        ["Ostatní dílčí základy daně (Kč)", input.otherBase],
        ["Nezdanitelné částky a odpočty (Kč)", input.deductions],
        ["Sleva na poplatníka", input.taxpayerCredit ? "Ano" : "Ne"],
        ["Další slevy na dani (Kč)", input.otherCredits],
        ["Počet uplatňovaných dětí", input.children],
        ["Nárok na daňový bonus", input.bonusEligible ? "Ano" : "Ne"],
        ["Zaplacené zálohy a sražená daň (Kč)", input.paidAdvances],
        ...(current.invoiceSummary ? [
          [],
          ["Propojení s přiznáním DPH", "Hodnota"],
          ["Vydané faktury (počet)", current.invoiceSummary.issuedCount],
          ["Přijaté faktury (počet)", current.invoiceSummary.receivedCount],
          ["DPH na výstupu (Kč)", current.invoiceSummary.outputVat],
          ["Odpočet DPH (Kč)", current.invoiceSummary.inputVat],
          [current.invoiceSummary.vatBalance >= 0 ? "Vlastní daňová povinnost DPH (Kč)" : "Nadměrný odpočet DPH (Kč)", Math.abs(current.invoiceSummary.vatBalance)],
        ] : []),
        [],
        ["Výpočet", "Částka (Kč)"],
        ["Dílčí základ ze samostatné činnosti", result.businessBase],
        ["Základ před odpočty", result.baseBeforeDeductions],
        ["Uplatněné odpočty", result.deductionsApplied],
        ["Zaokrouhlený základ daně", result.taxBase],
        ["Daň před slevami", result.taxBeforeCredits],
        ["Uplatněná sleva na poplatníka", -result.taxpayerCreditApplied],
        ["Uplatněné další slevy", -result.otherCreditsApplied],
        ["Uplatněné zvýhodnění na děti", -result.childCreditApplied],
        ["Daň po slevách", result.taxAfterCredits],
        ["Daňový bonus", result.bonus],
        ["Zaplacené zálohy a sražená daň", -result.paidAdvances],
        ["Výsledek", result.balance > 0 ? "K doplatku" : result.balance < 0 ? "Přeplatek" : "Vyrovnaná daň"],
        ["Částka k doplatku", result.amountToPay],
        ["Přeplatek", result.overpayment],
        [],
        ["Poznámka", "Orientační podklad pro rok 2026, nikoli oficiální daňové přiznání."],
      ]);
      sheet["!cols"] = [{ wch: 54 }, { wch: 34 }];
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, sheet, "Daň z příjmů");
      XLSX.writeFile(workbook, incomeTaxExportName(current.year, "xlsx"));
      toast.success("Výpočet daně z příjmů byl uložen do Excelu.");
    } catch {
      toast.error("Export do Excelu se nezdařil.");
    } finally {
      setExporting(null);
    }
  };

  return (
    <AppShell>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Daň z příjmů</h1>
          <p className="mt-2 text-muted-foreground">{taxpayer === "fo" ? "Fyzická osoba · OSVČ" : "Právnická osoba · s.r.o."} · celý kalendářní rok</p>
        </div>
        {taxpayer === "fo" && <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={exportDisabled} onClick={exportPdf}><FileDown />{exporting === "pdf" ? "Ukládám…" : "Export PDF"}</Button>
          <Button variant="outline" disabled={exportDisabled} onClick={exportXlsx}><FileSpreadsheet />{exporting === "xlsx" ? "Ukládám…" : "Export Excel"}</Button>
        </div>}
      </div>

      <Tabs value={taxpayer} onValueChange={(value) => {
        if (value !== "fo" && value !== "po") return;
        setTaxpayer(value); clearCalculation(); setError("");
      }} className="mb-6">
        <TabsList aria-label="Typ poplatníka" className="h-auto w-full sm:w-auto">
          <TabsTrigger value="fo" disabled={exporting !== null || invoiceLoading}>OSVČ (fyzická osoba)</TabsTrigger>
          <TabsTrigger value="po" disabled={exporting !== null || invoiceLoading}>S.r.o. (právnická osoba)</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="mb-8 flex flex-wrap items-end gap-3" aria-label="Období daně z příjmů">
        <div className="space-y-1.5">
          <Label htmlFor="income-tax-year">Zdaňovací rok</Label>
          <Input id="income-tax-year" className="w-28" type="number" min={1} max={9999} value={year} disabled={exporting !== null || invoiceLoading} onChange={(event) => {
            const next = Number(event.target.value);
            if (Number.isInteger(next) && next >= 1 && next <= 9999) changeYear(next);
          }} />
        </div>
        <div className="flex gap-1">
          <Button variant="outline" size="icon" aria-label="Předchozí rok" title="Předchozí rok" disabled={exporting !== null || invoiceLoading || year === 1} onClick={() => changeYear(shiftIncomeTaxYear(year, -1))}><ChevronLeft /></Button>
          <Button variant="outline" size="icon" aria-label="Následující rok" title="Následující rok" disabled={exporting !== null || invoiceLoading || year === 9999} onClick={() => changeYear(shiftIncomeTaxYear(year, 1))}><ChevronRight /></Button>
        </div>
        <p className="pb-2 text-sm text-muted-foreground">{formatDate(period.from)} – {formatDate(period.to)}</p>
      </div>
      {!period.supported && <p role="alert" className="mb-6 text-sm text-destructive">Pro rok {year} zatím nejsou doplněné parametry. Pro výpočet a export vyberte rok 2026.</p>}

      {taxpayer === "fo" && (
        <Card className="mb-8 shadow-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg"><FileText className="h-5 w-5 text-primary" />Podklady z faktur a DPH</CardTitle>
            <CardDescription>Stejné faktury a kalendářní období {formatDate(period.from)} – {formatDate(period.to)} jako v přiznání DPH.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              <Button onClick={loadInvoiceBasis} disabled={!period.supported || invoiceLoading || exporting !== null}>
                <RefreshCw className={invoiceLoading ? "animate-spin" : ""} />
                {invoiceLoading ? "Načítám faktury…" : "Načíst faktury a DPH"}
              </Button>
              <Button variant="outline" asChild>
                <Link to="/priznani" search={{ from: period.from, to: period.to }}>
                  <FileText />Otevřít přiznání DPH za rok {year}
                </Link>
              </Button>
            </div>
            {invoiceSummary ? (
              <div className="mt-5 border-t pt-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div><p className="text-sm text-muted-foreground">Příjmy z {invoiceSummary.issuedCount} vydaných faktur (bez DPH)</p><p className="mt-1 text-xl font-semibold tabular-nums">{formatCurrency(invoiceSummary.businessRevenue)}</p></div>
                  <div><p className="text-sm text-muted-foreground">Výdaje z {invoiceSummary.receivedCount} přijatých faktur (bez DPH)</p><p className="mt-1 text-xl font-semibold tabular-nums">{formatCurrency(invoiceSummary.businessExpenses)}</p></div>
                </div>
                <div className="mt-4 rounded-md bg-muted p-4 text-sm">
                  <p>DPH na výstupu {formatCurrency(invoiceSummary.outputVat)} · odpočet {formatCurrency(invoiceSummary.inputVat)}</p>
                  <p data-testid="income-tax-vat-result" className="mt-1 font-medium">{invoiceSummary.vatBalance >= 0 ? "Očekávaná vlastní daňová povinnost" : "Očekávaný nadměrný odpočet"}: <span className="text-primary">{formatCurrency(Math.abs(invoiceSummary.vatBalance))}</span></p>
                </div>
                <p className="mt-3 text-xs leading-5 text-muted-foreground">Příjmy a výdaje byly předvyplněny bez DPH. Daňovou uznatelnost výdajů a nárok na odpočet DPH před výpočtem zkontrolujte; výsledek DPH se do daně z příjmů nezapočítává.</p>
              </div>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">Načtením předvyplníte pouze roční příjmy a skutečné výdaje. Ostatní údaje můžete doplnit ručně.</p>
            )}
            {invoiceError && <p role="alert" className="mt-4 text-sm text-destructive">{invoiceError}</p>}
          </CardContent>
        </Card>
      )}

      {taxpayer === "po" ? <CorporateTaxCalculator key={year} year={year} /> : <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <form className="space-y-6" onSubmit={submit}>
          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Příjmy a výdaje</h2>
              <p className="mt-1 text-sm text-muted-foreground">Zadejte roční částky ze skutečně vedené evidence.</p>
            </div>
            <MoneyField id="business-revenue" label="Příjmy ze samostatné činnosti (Kč)" value={values.businessRevenue} onChange={(value) => updateValue("businessRevenue", value)} />
            <MoneyField id="business-expenses" label="Skutečné výdaje ze samostatné činnosti (Kč)" value={values.businessExpenses} onChange={(value) => updateValue("businessExpenses", value)} />
            <MoneyField id="employment-base" label="Základ daně ze zaměstnání (Kč)" value={values.employmentBase} onChange={(value) => updateValue("employmentBase", value)} hint="Roční dílčí základ podle potvrzení zaměstnavatele." />
            <MoneyField id="other-base" label="Ostatní dílčí základy daně (Kč)" value={values.otherBase} onChange={(value) => updateValue("otherBase", value)} hint="Například pronájem nebo ostatní příjmy; bez příjmů, které nepodléhají dani." />
          </section>

          <section className="space-y-4 border-t pt-6">
            <h2 className="text-lg font-semibold">Odpočty a slevy</h2>
            <MoneyField id="deductions" label="Nezdanitelné částky a odpočty (Kč)" value={values.deductions} onChange={(value) => updateValue("deductions", value)} hint="Například dary, úroky z úvěru, penzijní připojištění nebo životní pojištění." />
            <div className="flex items-start gap-3">
              <Checkbox id="taxpayer-credit" checked={taxpayerCredit} onCheckedChange={(checked) => { setTaxpayerCredit(checked === true); clearCalculation(); }} />
              <Label htmlFor="taxpayer-credit" className="leading-5">Uplatnit roční slevu na poplatníka {formatCurrency(INCOME_TAX_2026.taxpayerCredit)}</Label>
            </div>
            <MoneyField id="other-credits" label="Další slevy na dani (Kč)" value={values.otherCredits} onChange={(value) => updateValue("otherCredits", value)} hint="Například sleva na manžela nebo invaliditu; zadejte částku po kontrole nároku." />
            <div className="space-y-2">
              <Label htmlFor="tax-children">Počet uplatňovaných dětí</Label>
              <Input id="tax-children" type="number" min={0} max={20} step={1} required value={values.children} onChange={(event) => updateValue("children", event.target.value)} />
              <p className="text-xs text-muted-foreground">Roční zvýhodnění: první dítě 15 204 Kč, druhé 22 320 Kč, třetí a další 27 840 Kč. Bez ZTP/P.</p>
            </div>
            <div className="flex items-start gap-3">
              <Checkbox id="bonus-eligible" checked={bonusEligible} disabled={Number(values.children) === 0} onCheckedChange={(checked) => { setBonusEligible(checked === true); clearCalculation(); }} />
              <Label htmlFor="bonus-eligible" className="leading-5">Splňuji podmínky daňového bonusu, včetně ročního příjmu alespoň {formatCurrency(INCOME_TAX_2026.minimumAnnualIncomeForBonus)}</Label>
            </div>
          </section>

          <section className="space-y-4 border-t pt-6">
            <h2 className="text-lg font-semibold">Zaplacené zálohy</h2>
            <MoneyField id="paid-advances" label="Zálohy na daň a daň sražená zaměstnavatelem (Kč)" value={values.paidAdvances} onChange={(value) => updateValue("paidAdvances", value)} />
          </section>
          <Button type="submit" disabled={!period.supported || invoiceLoading}><Calculator />Vypočítat daň</Button>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </form>

        <section ref={reportRef} aria-label="Výsledek výpočet daně z příjmů" className="income-tax-report print-area min-w-0 border-t bg-background pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
          {calculation ? <TaxReport calculation={calculation} /> : (
            <div className="flex min-h-96 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
              <Landmark className="h-10 w-10" />
              <h2 className="text-lg font-medium">Roční daň z příjmů</h2>
              <p className="max-w-xs text-sm">Vyplňte údaje a výpočet zobrazí daň, bonus i částku k doplatku nebo přeplatek.</p>
            </div>
          )}
        </section>
      </div>}
      <div className="mt-10 border-t pt-5 text-xs leading-5 text-muted-foreground">
        {taxpayer === "fo" ? <p>Orientační výpočet pro fyzickou osobu za rok 2026. Používá skutečné výdaje, ne paušální; nezahrnuje převedení ztrát z minulých let, solidární zvláštní režimy, ZTP/P ani kontrolu všech podmínek odpočtů a slev.</p> : <p>Orientační výpočet pro běžnou s.r.o. za kalendářní rok 2026. Odpočty a slevy zadávejte po ověření nároku a zákonných limitů. Zvláštní režimy a hospodářský rok nejsou zahrnuty. <a href="https://financnisprava.gov.cz/cs/dane/danovy-system-cr/popis-systemu" target="_blank" rel="noreferrer" className="underline">Sazby podle finanční správy</a>.</p>}
        <p className="mt-2">Nejde o oficiální formulář přiznání. Oficiální podání proveďte přes <a href="https://www.financnisprava.gov.cz/cs/dane/dan-z-prijmu" target="_blank" rel="noreferrer" className="underline">portál finanční správy</a> nebo datovou schránkou.</p>
      </div>
    </AppShell>
  );
}

function TaxReport({ calculation }: { calculation: SubmittedCalculation }) {
  const { input, result } = calculation;
  const period = incomeTaxPeriodInfo(calculation.year);
  const rows: [string, number][] = [
    ["Dílčí základ ze samostatné činnosti", result.businessBase],
    ["Základ daně ze zaměstnání", input.employmentBase],
    ["Ostatní dílčí základy", input.otherBase],
    ["Základ před odpočty", result.baseBeforeDeductions],
    ["Uplatněné odpočty", -result.deductionsApplied],
    ["Zaokrouhlený základ daně", result.taxBase],
    ["Daň před slevami (15 / 23 %)", result.taxBeforeCredits],
    ["Sleva na poplatníka", -result.taxpayerCreditApplied],
    ["Další slevy", -result.otherCreditsApplied],
    ["Uplatněné zvýhodnění na děti", -result.childCreditApplied],
    ["Zaplacené zálohy a sražená daň", -result.paidAdvances],
  ];
  return (
    <>
      <div className="mb-6 border-b pb-5">
        <p className="text-sm font-medium text-primary">Accountrix</p>
        <h2 className="mt-1 text-2xl font-semibold">Daň z příjmů FO — {period.label}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{formatDate(period.from)} – {formatDate(period.to)}</p>
      </div>
      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <Card className="shadow-card"><CardContent className="p-4"><p className="text-sm text-muted-foreground">Daň po slevách</p><p className="mt-1 text-2xl font-bold tabular-nums">{formatCurrency(result.taxAfterCredits)}</p></CardContent></Card>
        <Card className="shadow-card"><CardContent className="p-4"><p className="text-sm text-muted-foreground">{result.balance > 0 ? "K doplatku" : result.balance < 0 ? "Přeplatek" : "Vyrovnaná daň"}</p><p data-testid="income-tax-balance" className="mt-1 text-2xl font-bold text-primary tabular-nums">{formatCurrency(result.balance > 0 ? result.amountToPay : result.overpayment)}</p></CardContent></Card>
      </div>
      <dl className="space-y-3 text-sm">
        {rows.map(([label, amount]) => <div key={label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3"><dt className="text-muted-foreground">{label}</dt><dd className="text-right font-medium whitespace-nowrap tabular-nums">{formatCurrency(amount)}</dd></div>)}
      </dl>
      <div className="mt-6 grid gap-3 border-t pt-6 text-sm sm:grid-cols-2">
        <div><span className="text-muted-foreground">Celkové zvýhodnění na děti: </span><strong>{formatCurrency(result.childCredit)}</strong></div>
        <div><span className="text-muted-foreground">Daňový bonus: </span><strong>{formatCurrency(result.bonus)}</strong></div>
        <div><span className="text-muted-foreground">Uplatňované děti: </span><strong>{input.children}</strong></div>
        <div><span className="text-muted-foreground">Nárok na bonus: </span><strong>{input.bonusEligible ? "potvrzen" : "neuplatněn"}</strong></div>
      </div>
      {calculation.invoiceSummary && (
        <div className="mt-6 border-t pt-4 text-sm">
          <h3 className="font-semibold">Propojení s přiznáním DPH</h3>
          <p className="mt-2 text-muted-foreground">Základ příjmů a výdajů pochází z {calculation.invoiceSummary.issuedCount} vydaných a {calculation.invoiceSummary.receivedCount} přijatých faktur za stejné období.</p>
          <p className="mt-2">DPH na výstupu {formatCurrency(calculation.invoiceSummary.outputVat)} · odpočet {formatCurrency(calculation.invoiceSummary.inputVat)}</p>
          <p className="mt-1 font-medium">{calculation.invoiceSummary.vatBalance >= 0 ? "Vlastní daňová povinnost DPH" : "Nadměrný odpočet DPH"}: {formatCurrency(Math.abs(calculation.invoiceSummary.vatBalance))}</p>
        </div>
      )}
      {result.businessLoss > 0 && <p className="mt-5 border-t pt-4 text-sm text-muted-foreground">Vykázaná ztráta ze samostatné činnosti: {formatCurrency(result.businessLoss)}. Její případný odpočet v dalších letech tento výpočet neřeší.</p>}
      <p className="mt-6 border-t pt-4 text-xs leading-5 text-muted-foreground">Orientační podklad pro daň z příjmů fyzických osob za rok 2026. Nejde o oficiální daňové přiznání.</p>
    </>
  );
}

function MoneyField({ id, label, value, onChange, hint }: { id: string; label: string; value: string; onChange: (value: string) => void; hint?: string }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" inputMode="decimal" min={0} step="0.01" required value={value} onChange={(event) => onChange(event.target.value)} />
      {hint && <p className="text-xs leading-5 text-muted-foreground">{hint}</p>}
    </div>
  );
}
