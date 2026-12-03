import { useRef, useState, type FormEvent } from "react";
import { Calculator, FileDown, FileSpreadsheet, Landmark } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { calculateCorporateTax, incomeTaxExportName, incomeTaxPeriodInfo, type CorporateTaxInput, type CorporateTaxResult } from "@/lib/income-tax";
import { downloadElementAsPdf } from "@/lib/invoice-pdf";
import { formatCurrency, formatDate } from "@/lib/invoice-utils";

const fields: { key: keyof CorporateTaxInput; label: string; hint: string; signed?: boolean }[] = [
  { key: "accountingProfit", label: "Účetní výsledek hospodaření před zdaněním (Kč)", hint: "Zisk jako kladná částka, ztráta jako záporná.", signed: true },
  { key: "increasingAdjustments", label: "Položky zvyšující základ daně (Kč)", hint: "Například daňově neuznatelné náklady." },
  { key: "decreasingAdjustments", label: "Položky snižující základ daně (Kč)", hint: "Například osvobozené nebo již zdaněné výnosy." },
  { key: "deductions", label: "Odčitatelné položky a dary (Kč)", hint: "Zadejte pouze částku, na kterou máte nárok, po kontrole zákonných limitů; například uplatnitelnou ztrátu z minulých let." },
  { key: "taxCredits", label: "Slevy na dani právnické osoby (Kč)", hint: "Pouze slevy platné pro společnost, například za zaměstnávání osob se zdravotním postižením; nikoli osobní či dětské slevy." },
  { key: "paidAdvances", label: "Zaplacené zálohy na daň (Kč)", hint: "Zálohy za vybraný zdaňovací rok." },
];
const initial = { accountingProfit: "0", increasingAdjustments: "0", decreasingAdjustments: "0", deductions: "0", taxCredits: "0", paidAdvances: "0" };
type Calculation = { input: CorporateTaxInput; result: CorporateTaxResult };

function resultRows(result: CorporateTaxResult): [string, number][] {
  return [
    ["Upravený výsledek hospodaření", result.adjustedProfit],
    ["Základ před odpočty", result.baseBeforeDeductions],
    ["Uplatněné odpočty", -result.deductionsApplied],
    ["Základ daně zaokrouhlený na tisíce dolů", result.taxBase],
    ["Daň před slevami (21 %)", result.taxBeforeCredits],
    ["Uplatněné slevy", -result.taxCreditsApplied],
    ["Daň po slevách", result.taxAfterCredits],
    ["Zaplacené zálohy", -result.paidAdvances],
    ["Daňová ztráta", result.taxLoss],
    ["Částka k doplatku", result.amountToPay],
    ["Přeplatek", result.overpayment],
  ];
}

export function CorporateTaxCalculator({ year }: { year: number }) {
  const [values, setValues] = useState(initial);
  const [calculation, setCalculation] = useState<Calculation | null>(null);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const reportRef = useRef<HTMLElement>(null);
  const period = incomeTaxPeriodInfo(year);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!period.supported) return;
    try {
      const input: CorporateTaxInput = {
        accountingProfit: Number(values.accountingProfit), increasingAdjustments: Number(values.increasingAdjustments),
        decreasingAdjustments: Number(values.decreasingAdjustments), deductions: Number(values.deductions),
        taxCredits: Number(values.taxCredits), paidAdvances: Number(values.paidAdvances),
      };
      setCalculation({ input, result: calculateCorporateTax(input) });
      setError("");
    } catch (cause) {
      setCalculation(null);
      setError(cause instanceof Error ? cause.message : "Zkontrolujte zadané údaje.");
    }
  };

  const exportReport = async (extension: "pdf" | "xlsx") => {
    if (!calculation || !reportRef.current || exporting) return;
    setExporting(true);
    try {
      const filename = incomeTaxExportName(year, extension, "po");
      if (extension === "pdf") await downloadElementAsPdf(reportRef.current, filename);
      else {
        const XLSX = await import("xlsx");
        const sheet = XLSX.utils.aoa_to_sheet([
          ["Accountrix — Orientační výpočet daně z příjmů PO (s.r.o.)"],
          ["Zdaňovací období", period.label], ["Od", period.from], ["Do", period.to], [],
          ["Zadané údaje", "Částka (Kč)"], ...fields.map((field) => [field.label, calculation.input[field.key]]), [],
          ["Výpočet", "Částka (Kč)"], ...resultRows(calculation.result), [],
          ["Poznámka", "Orientační podklad pro běžnou s.r.o. za rok 2026, nikoli oficiální daňové přiznání. Nárok na odpočty a slevy musí být ověřen."],
        ]);
        sheet["!cols"] = [{ wch: 62 }, { wch: 38 }];
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, sheet, "Daň z příjmů PO");
        XLSX.writeFile(workbook, filename);
      }
      toast.success("Výpočet daně s.r.o. byl uložen.");
    } catch { toast.error("Výpočet se nepodařilo exportovat."); }
    finally { setExporting(false); }
  };

  return <>
    <div className="mb-6 flex flex-wrap justify-end gap-2">
      <Button variant="outline" disabled={!calculation || exporting} onClick={() => exportReport("pdf")}><FileDown />Export PDF</Button>
      <Button variant="outline" disabled={!calculation || exporting} onClick={() => exportReport("xlsx")}><FileSpreadsheet />Export Excel</Button>
    </div>
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <form onSubmit={submit} className="space-y-5">
        <h2 className="text-lg font-semibold">Výsledek hospodaření a daňové úpravy</h2>
        {fields.map((field) => <div key={field.key} className="space-y-2">
          <Label htmlFor={`corporate-${field.key}`}>{field.label}</Label>
          <Input id={`corporate-${field.key}`} type="number" inputMode="decimal" {...(field.signed ? {} : { min: 0 })} step="0.01" required disabled={exporting} value={values[field.key]} onChange={(event) => {
            setValues((current) => ({ ...current, [field.key]: event.target.value })); setCalculation(null); setError("");
          }} />
          <p className="text-xs leading-5 text-muted-foreground">{field.hint}</p>
        </div>)}
        <Button type="submit" disabled={!period.supported || exporting}><Calculator />Vypočítat daň</Button>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </form>
      <section ref={reportRef} aria-label="Výsledek daně s.r.o." className="income-tax-report print-area min-w-0 border-t bg-background pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
        {calculation ? <>
          <div className="mb-6 border-b pb-5">
            <p className="text-sm font-medium text-primary">Accountrix</p>
            <h2 className="mt-1 text-2xl font-semibold">Daň z příjmů PO — {period.label}</h2>
            <p className="mt-1 text-sm text-muted-foreground">S.r.o. · {formatDate(period.from)} – {formatDate(period.to)}</p>
          </div>
          <div className="mb-6 grid gap-4 sm:grid-cols-2">
            <div><p className="text-sm text-muted-foreground">Daň po slevách</p><p className="mt-1 text-2xl font-bold tabular-nums">{formatCurrency(calculation.result.taxAfterCredits)}</p></div>
            <div><p className="text-sm text-muted-foreground">{calculation.result.balance > 0 ? "K doplatku" : calculation.result.balance < 0 ? "Přeplatek" : "Vyrovnaná daň"}</p><p data-testid="corporate-tax-balance" className="mt-1 text-2xl font-bold text-primary tabular-nums">{formatCurrency(calculation.result.balance > 0 ? calculation.result.amountToPay : calculation.result.overpayment)}</p></div>
          </div>
          <dl className="space-y-3 text-sm">{resultRows(calculation.result).map(([label, amount]) => <div key={label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3"><dt className="text-muted-foreground">{label}</dt><dd className="text-right font-medium whitespace-nowrap tabular-nums">{formatCurrency(amount)}</dd></div>)}</dl>
          <div className="mt-6 border-t pt-4">
            <h3 className="mb-3 text-sm font-semibold">Zadané údaje</h3>
            <dl className="space-y-3 text-sm">{fields.map((field) => <div key={field.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3"><dt className="text-muted-foreground">{field.label}</dt><dd className="text-right whitespace-nowrap">{formatCurrency(calculation.input[field.key])}</dd></div>)}</dl>
          </div>
          <p className="mt-6 border-t pt-4 text-xs leading-5 text-muted-foreground">Orientační podklad pro běžnou s.r.o. za rok 2026. Nejde o oficiální daňové přiznání. Nárok a limity odpočtů i slev ověřte samostatně. Nezahrnuje zvláštní režimy, zahraniční zápočty ani daň z dividend.</p>
        </> : <div className="flex min-h-96 flex-col items-center justify-center gap-3 text-center text-muted-foreground"><Landmark className="h-10 w-10" /><h2 className="text-lg font-medium">Roční daň s.r.o.</h2><p className="text-sm">Základní sazba 21 % · základ na celé tisíce dolů</p></div>}
      </section>
    </div>
  </>;
}