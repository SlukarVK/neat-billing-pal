import { useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Calculator, ChevronLeft, ChevronRight, FileDown, FileSpreadsheet, Wallet } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { calculatePayroll, PAYROLL_MONTHS, payrollExportName, payrollPeriodInfo, shiftPayrollPeriod, type PayrollPeriod } from "@/lib/payroll";
import { downloadElementAsPdf } from "@/lib/invoice-pdf";

export const Route = createFileRoute("/mzdy")({
  head: () => ({ meta: [
    { title: "Výpočet mezd 2026 — Accountrix" },
    { name: "description", content: "Měsíční výpočet čisté mzdy, daně a odvodů pro rok 2026 s exportem do PDF a Excelu." },
    { property: "og:title", content: "Výpočet mezd 2026 — Accountrix" },
    { property: "og:description", content: "Mzdová kalkulačka s výběrem období, rozpisem odvodů a exportem výpočtu do PDF a Excelu." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: PayrollPage,
});

const money = (value: number) => new Intl.NumberFormat("cs-CZ", { style: "currency", currency: "CZK", maximumFractionDigits: 2 }).format(value);
const date = (value: string) => new Intl.DateTimeFormat("cs-CZ").format(new Date(`${value}T00:00:00Z`));

function PayrollPage() {
  const now = new Date();
  const [period, setPeriod] = useState<PayrollPeriod>({ year: 2026, month: now.getFullYear() === 2026 ? now.getMonth() + 1 : 1 });
  const periodInfo = payrollPeriodInfo(period);
  const reportRef = useRef<HTMLElement>(null);
  const [exporting, setExporting] = useState<"pdf" | "xlsx" | null>(null);
  const [gross, setGross] = useState("");
  const [children, setChildren] = useState("0");
  const [priorBase, setPriorBase] = useState("0");
  const [declaration, setDeclaration] = useState(true);
  const [exemptMinimum, setExemptMinimum] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  let result: ReturnType<typeof calculatePayroll> | null = null;
  let error = "";
  if (periodInfo.supported && (gross !== "" || submitted)) {
    try {
      result = calculatePayroll({ gross: Number(gross), children: Number(children), declaration, exemptHealthMinimum: exemptMinimum, priorSocialBase: Number(priorBase) });
    } catch (e) { error = e instanceof Error ? e.message : "Zkontrolujte zadané údaje."; }
  }
  const rows: [string, number][] = result ? [
    ["Hrubá mzda", result.gross],
    ["Sociální pojištění zaměstnance (7,1 %)", -result.employeeSocial],
    ["Zdravotní pojištění zaměstnance", -result.employeeHealth],
    ["Z toho doplatek do zdravotního minima", -result.healthTopUp],
    ["Základ zálohy na daň", result.taxBase],
    ["Záloha na daň před slevami (15 / 23 %)", result.taxBeforeCredits],
    ["Uplatněná sleva na poplatníka", result.taxpayerCredit],
    ["Daňové zvýhodnění na děti", result.childCredit],
    ["Záloha na daň po slevách", -result.tax],
    ["Vyplacený daňový bonus", result.bonus],
  ] : [];
  const exportDisabled = !result || exporting !== null;

  const exportPdf = async () => {
    if (!reportRef.current || exportDisabled) return;
    setExporting("pdf");
    try {
      await downloadElementAsPdf(reportRef.current, payrollExportName(period, "pdf"));
      toast.success("Výpočet mzdy byl uložen jako PDF.");
    } catch { toast.error("PDF se nepodařilo vytvořit."); }
    finally { setExporting(null); }
  };

  const exportXlsx = async () => {
    if (!result || exportDisabled) return;
    const current = result;
    setExporting("xlsx");
    try {
      const XLSX = await import("xlsx");
      const sheet = XLSX.utils.aoa_to_sheet([
        ["Accountrix — Výpočet mzdy"],
        ["Období", periodInfo.label],
        ["Od", periodInfo.from],
        ["Do", periodInfo.to],
        [],
        ["Zadané údaje", "Hodnota"],
        ["Hrubá měsíční mzda (Kč)", current.gross],
        ["Podepsané prohlášení poplatníka", declaration ? "Ano" : "Ne"],
        ["Počet uplatňovaných dětí", Number(children)],
        ["Výjimka z minimálního základu ZP", exemptMinimum ? "Ano" : "Ne"],
        ["Předchozí sociální vyměřovací základ (Kč)", Number(priorBase)],
        [],
        ["Rozpis mzdy", "Částka (Kč)"],
        ...rows,
        ["Čistá mzda k výplatě", current.net],
        ["Náklady zaměstnavatele", current.employerCost],
        [],
        ["Odvody zaměstnavatele", "Částka (Kč)"],
        ["Sociální pojištění (24,8 %)", current.employerSocial],
        ["Zdravotní pojištění (9 %)", current.employerHealth],
        [],
        ["Poznámka", "Orientační výpočet běžného pojištěného zaměstnání za celý kalendářní měsíc roku 2026."],
      ]);
      sheet["!cols"] = [{ wch: 58 }, { wch: 24 }];
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, sheet, "Výpočet mzdy");
      XLSX.writeFile(workbook, payrollExportName(period, "xlsx"));
      toast.success("Výpočet mzdy byl uložen do Excelu.");
    } catch { toast.error("Export do Excelu se nezdařil."); }
    finally { setExporting(null); }
  };

  return <AppShell>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold">Výpočet mezd</h1>
        <p className="mt-2 text-muted-foreground">Česká republika · 2026 · pracovní poměr · celý kalendářní měsíc</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={exportDisabled} onClick={exportPdf}><FileDown />{exporting === "pdf" ? "Ukládám…" : "Export PDF"}</Button>
        <Button variant="outline" disabled={exportDisabled} onClick={exportXlsx}><FileSpreadsheet />{exporting === "xlsx" ? "Ukládám…" : "Export Excel"}</Button>
      </div>
    </div>

    <div className="mb-6 flex flex-wrap items-end gap-4" aria-label="Období výpočtu mzdy">
      <div className="space-y-1.5">
        <Label htmlFor="payroll-year">Rok</Label>
        <Input id="payroll-year" className="w-24" type="number" min={1} max={9999} value={period.year} disabled={exporting !== null} onChange={(event) => {
          const year = Number(event.target.value);
          if (Number.isInteger(year) && year >= 1 && year <= 9999) setPeriod({ ...period, year });
        }} />
      </div>
      <div className="w-40 space-y-1.5">
        <Label>Měsíc</Label>
        <Select value={String(period.month)} disabled={exporting !== null} onValueChange={(month) => setPeriod({ ...period, month: Number(month) })}>
          <SelectTrigger aria-label="Měsíc výpočtu mzdy"><SelectValue /></SelectTrigger>
          <SelectContent>{PAYROLL_MONTHS.map((name, index) => <SelectItem key={name} value={String(index + 1)}>{name}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="flex gap-1">
        <Button variant="outline" size="icon" aria-label="Předchozí měsíc" title="Předchozí měsíc" disabled={exporting !== null || (period.year === 1 && period.month === 1)} onClick={() => setPeriod(shiftPayrollPeriod(period, -1))}><ChevronLeft /></Button>
        <Button variant="outline" size="icon" aria-label="Následující měsíc" title="Následující měsíc" disabled={exporting !== null || (period.year === 9999 && period.month === 12)} onClick={() => setPeriod(shiftPayrollPeriod(period, 1))}><ChevronRight /></Button>
      </div>
      <p className="pb-2 text-sm text-muted-foreground">{periodInfo.label} · {date(periodInfo.from)} – {date(periodInfo.to)}</p>
    </div>
    {!periodInfo.supported && <p role="alert" className="mb-6 text-sm text-destructive">Pro rok {period.year} zatím nejsou doplněné mzdové parametry. Vyberte rok 2026.</p>}

    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); setSubmitted(true); }}>
        <h2 className="text-lg font-semibold">Mzdové údaje</h2>
        <div className="space-y-2">
          <Label htmlFor="gross">Hrubá měsíční mzda (Kč)</Label>
          <Input id="gross" type="number" inputMode="decimal" min="0.01" step="0.01" required value={gross} onChange={(e) => setGross(e.target.value)} placeholder="Např. 40 000" className="h-12 text-lg" />
        </div>
        <div className="flex items-start gap-3">
          <Checkbox id="declaration" checked={declaration} onCheckedChange={(v) => setDeclaration(v === true)} />
          <Label htmlFor="declaration" className="leading-5">Podepsané prohlášení poplatníka — sleva 2 570 Kč / měsíc</Label>
        </div>
        <div className="space-y-2">
          <Label htmlFor="children">Počet uplatňovaných dětí</Label>
          <Input id="children" type="number" min="0" max="20" step="1" required disabled={!declaration} value={children} onChange={(e) => setChildren(e.target.value)} />
          <p className="text-xs text-muted-foreground">První dítě 1 267 Kč, druhé 1 860 Kč, třetí a další 2 320 Kč. Bez ZTP/P.</p>
        </div>
        <div className="flex items-start gap-3">
          <Checkbox id="minimum" checked={exemptMinimum} onCheckedChange={(v) => setExemptMinimum(v === true)} />
          <Label htmlFor="minimum" className="leading-5">Výjimka z minimálního základu zdravotního pojištění (např. státní pojištěnec)</Label>
        </div>
        <div className="space-y-2">
          <Label htmlFor="prior-base">Sociální vyměřovací základ od začátku roku před tímto měsícem (Kč)</Label>
          <Input id="prior-base" type="number" min="0" step="0.01" required value={priorBase} onChange={(e) => setPriorBase(e.target.value)} />
          <p className="text-xs text-muted-foreground">U tohoto zaměstnavatele; roční maximum 2 350 416 Kč.</p>
        </div>
        <Button type="submit" disabled={!periodInfo.supported}><Calculator className="mr-2 h-4 w-4" />Vypočítat mzdu</Button>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </form>
      <section ref={reportRef} aria-label="Výsledek výpočtu" className="payroll-report print-area min-w-0 border-t bg-background pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
        {result ? <>
          <div className="mb-6 border-b pb-5">
            <p className="text-sm font-medium text-primary">Accountrix</p>
            <h2 className="mt-1 text-2xl font-semibold">Výpočet mzdy — {periodInfo.label}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{date(periodInfo.from)} – {date(periodInfo.to)}</p>
          </div>
          <div className="mb-6 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div><span className="text-muted-foreground">Prohlášení: </span><strong>{declaration ? "podepsané" : "nepodepsané"}</strong></div>
            <div><span className="text-muted-foreground">Uplatňované děti: </span><strong>{children}</strong></div>
            <div><span className="text-muted-foreground">Výjimka z minima ZP: </span><strong>{exemptMinimum ? "ano" : "ne"}</strong></div>
            <div><span className="text-muted-foreground">Předchozí základ SP: </span><strong>{money(Number(priorBase))}</strong></div>
          </div>
          <div className="border-b pb-6">
            <p className="text-sm text-muted-foreground">Čistá mzda k výplatě</p>
            <p data-testid="net-pay" className="mt-2 break-words text-3xl font-bold text-primary tabular-nums">{money(result.net)}</p>
            <div className="mt-5 flex flex-wrap justify-between gap-2 text-sm">
              <span>Náklady zaměstnavatele</span>
              <strong data-testid="employer-cost" className="tabular-nums">{money(result.employerCost)}</strong>
            </div>
          </div>
          <h2 className="mt-6 mb-3 text-lg font-semibold">Rozpis mzdy</h2>
          <dl className="space-y-3 text-sm">{rows.map(([label, amount]) => <div key={label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3"><dt className="text-muted-foreground">{label}</dt><dd className="text-right font-medium whitespace-nowrap tabular-nums">{money(amount)}</dd></div>)}</dl>
          <h2 className="mt-6 mb-3 border-t pt-6 text-lg font-semibold">Odvody zaměstnavatele</h2>
          <dl className="space-y-3 text-sm">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3"><dt className="text-muted-foreground">Sociální pojištění (24,8 %)</dt><dd className="font-medium whitespace-nowrap tabular-nums">{money(result.employerSocial)}</dd></div>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3"><dt className="text-muted-foreground">Zdravotní pojištění (9 %)</dt><dd className="font-medium whitespace-nowrap tabular-nums">{money(result.employerHealth)}</dd></div>
          </dl>
          <p className="mt-6 border-t pt-4 text-xs leading-5 text-muted-foreground">Orientační výpočet za celý kalendářní měsíc roku 2026. Nejde o oficiální výplatní pásku.</p>
        </> : <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-muted-foreground"><Wallet className="h-9 w-9" /><h2 className="text-lg font-medium">Čistá mzda</h2><p className="text-3xl tabular-nums">— Kč</p></div>}
      </section>
    </div>
    <div className="mt-8 border-t pt-5 text-xs leading-5 text-muted-foreground">
      <p>Orientační výpočet běžného pojištěného zaměstnání za celý měsíc. Nezahrnuje DPP/DPČ, nemoc, exekuce, benefity, invaliditu, slevy pracujících důchodců ani zvláštní sazby zaměstnavatele. Náklady nezahrnují zákonné úrazové pojištění. Nejde o mzdovou evidenci ani oficiální výplatní pásku; nevytváří účetní zápisy.</p>
      <p className="mt-2">Podklady: <a href="https://www.accord.cz/parametry-pro-mzdy-2026" target="_blank" rel="noreferrer" className="underline">parametry mezd 2026</a> · <a href="https://www.vzp.cz/platci/informace/zamestnavatel/vymerovaci-zaklad-a-vypocet-pojistneho/vypocet-pojistneho" target="_blank" rel="noreferrer" className="underline">výpočet zdravotního pojištění VZP</a></p>
    </div>
  </AppShell>;
}
