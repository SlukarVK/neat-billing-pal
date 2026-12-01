import { useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { FileDown, FileSpreadsheet, History, Loader2, Pencil, Plus, Printer, Search, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { formatCurrency, formatDate } from "@/lib/invoice-utils";
import { downloadElementAsPdf } from "@/lib/invoice-pdf";
import { monthlyGrossTotals, PAYROLL_MONTHS, PAYROLL_STATUS_LABELS, yearOverYear, type PayrollStatus } from "@/lib/payroll";

export const Route = createFileRoute("/zamestnanci")({
  head: () => ({ meta: [
    { title: "Evidence zaměstnanců — Accountrix" },
    { name: "description", content: "Osobní údaje zaměstnanců, historie výplat, export do PDF a Excelu a přehled vývoje mezd." },
    { property: "og:title", content: "Evidence zaměstnanců — Accountrix" },
    { property: "og:description", content: "Zaměstnanci, jejich výplaty po měsících, grafy a meziroční srovnání mezd." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: EmployeesPage,
});

const today = () => new Date().toISOString().slice(0, 10);
const toNumber = (value: string) => Number(value.replace(",", ".").replace(/\s/g, ""));
type PersonForm = { name: string; position: string; email: string; phone: string; address: string; birthDate: string; startDate: string; note: string; grossSalary: string };
const blankPerson = (): PersonForm => ({ name: "", position: "", email: "", phone: "", address: "", birthDate: "", startDate: today(), note: "", grossSalary: "" });
const blankPayment = (gross = "") => ({ grossSalary: gross, salaryDate: today(), status: "pripravena" as PayrollStatus });

function EmployeesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [personDialog, setPersonDialog] = useState<{ id: string | null; form: PersonForm } | null>(null);
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [payment, setPayment] = useState(blankPayment());
  const [chartYear, setChartYear] = useState(new Date().getFullYear());
  const [exporting, setExporting] = useState<"pdf" | "xlsx" | null>(null);
  const reportRef = useRef<HTMLDivElement>(null);

  const employeesQuery = useQuery({
    queryKey: ["employees"],
    queryFn: async () => {
      const { data, error } = await supabase.from("employees").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });
  const paymentsQuery = useQuery({
    queryKey: ["employee-payments"],
    queryFn: async () => {
      const { data, error } = await supabase.from("employee_payments").select("*").order("salary_date", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const employees = employeesQuery.data ?? [];
  const payments = paymentsQuery.data ?? [];
  const refresh = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ["employees"] }),
    queryClient.invalidateQueries({ queryKey: ["employee-payments"] }),
  ]);

  const paymentsByEmployee = useMemo(() => {
    const map = new Map<string, typeof payments>();
    for (const p of payments) map.set(p.employee_id, [...(map.get(p.employee_id) ?? []), p]);
    return map;
  }, [payments]);

  const needle = search.trim().toLowerCase();
  const filtered = employees.filter((e) => !needle || [e.name, e.position, e.email, e.phone, e.address].some((v) => v?.toLowerCase().includes(needle)));
  const historyEmployee = employees.find((e) => e.id === historyId) ?? null;
  const historyPayments = historyId ? paymentsByEmployee.get(historyId) ?? [] : [];

  const savePerson = useMutation({
    mutationFn: async () => {
      if (!user || !personDialog) throw new Error("Nejste přihlášeni.");
      const f = personDialog.form;
      const gross = toNumber(f.grossSalary);
      if (!f.name.trim()) throw new Error("Vyplňte jméno zaměstnance.");
      if (!Number.isFinite(gross) || gross <= 0) throw new Error("Vyplňte kladnou základní hrubou mzdu.");
      const details = {
        name: f.name.trim(), position: f.position.trim() || null, email: f.email.trim() || null, phone: f.phone.trim() || null,
        address: f.address.trim() || null, birth_date: f.birthDate || null, start_date: f.startDate || null, note: f.note.trim() || null, gross_salary: gross,
      };
      if (personDialog.id) {
        const { error } = await supabase.from("employees").update(details).eq("id", personDialog.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("employees").insert({ ...details, user_id: user.id, salary_date: f.startDate || today() });
        if (error) throw error;
      }
    },
    onSuccess: async () => {
      const edited = Boolean(personDialog?.id);
      setPersonDialog(null);
      await refresh();
      toast.success(edited ? "Údaje zaměstnance byly upraveny." : "Zaměstnanec byl přidán. Výplaty zadáte v jeho historii.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Zaměstnance se nepodařilo uložit."),
  });

  const removePerson = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("employees").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => { setHistoryId(null); await refresh(); toast.success("Zaměstnanec i jeho výplaty byly smazány."); },
    onError: () => toast.error("Zaměstnance se nepodařilo smazat."),
  });

  const addPayment = useMutation({
    mutationFn: async () => {
      if (!user || !historyId) throw new Error("Nejste přihlášeni.");
      const gross = toNumber(payment.grossSalary);
      if (!Number.isFinite(gross) || gross <= 0 || !payment.salaryDate) throw new Error("Vyplňte kladnou hrubou mzdu a datum.");
      const { error } = await supabase.from("employee_payments").insert({ user_id: user.id, employee_id: historyId, gross_salary: gross, salary_date: payment.salaryDate, status: payment.status });
      if (error) throw error;
    },
    onSuccess: async () => { setPayment(blankPayment(payment.grossSalary)); await refresh(); toast.success("Výplata byla přidána a objeví se v přehledu mezd."); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Výplatu se nepodařilo uložit."),
  });

  const changeStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: PayrollStatus }) => {
      const { error } = await supabase.from("employee_payments").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => { await refresh(); toast.success("Stav výplaty byl změněn."); },
    onError: () => toast.error("Stav výplaty se nepodařilo změnit."),
  });

  const removePayment = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("employee_payments").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => { await refresh(); toast.success("Výplata byla smazána."); },
    onError: () => toast.error("Výplatu se nepodařilo smazat."),
  });

  const openEdit = (e: (typeof employees)[number]) => setPersonDialog({ id: e.id, form: {
    name: e.name, position: e.position ?? "", email: e.email ?? "", phone: e.phone ?? "", address: e.address ?? "",
    birthDate: e.birth_date ?? "", startDate: e.start_date ?? "", note: e.note ?? "", grossSalary: String(e.gross_salary),
  } });
  const openHistory = (e: (typeof employees)[number]) => { setHistoryId(e.id); setPayment(blankPayment(String(e.gross_salary))); };

  const monthly = monthlyGrossTotals(payments, chartYear);
  const previous = monthlyGrossTotals(payments, chartYear - 1);
  const chartData = PAYROLL_MONTHS.map((label, i) => ({ month: label.slice(0, 3), [String(chartYear)]: monthly[i] ?? 0, [String(chartYear - 1)]: previous[i] ?? 0 }));
  const yoy = yearOverYear(payments, chartYear);
  const yearPaymentCount = payments.filter((p) => p.salary_date.startsWith(`${chartYear}-`)).length;
  const nameOf = (id: string) => employees.find((e) => e.id === id)?.name ?? "—";

  const exportXlsx = async () => {
    setExporting("xlsx");
    try {
      const XLSX = await import("xlsx");
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
        ["Jméno", "Pozice", "E-mail", "Telefon", "Adresa", "Datum narození", "Nástup", "Základní hrubá mzda", "Počet výplat", "Poznámka"],
        ...filtered.map((e) => [e.name, e.position ?? "", e.email ?? "", e.phone ?? "", e.address ?? "", e.birth_date ?? "", e.start_date ?? "", Number(e.gross_salary), paymentsByEmployee.get(e.id)?.length ?? 0, e.note ?? ""]),
      ]), "Zaměstnanci");
      const ids = new Set(filtered.map((e) => e.id));
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
        ["Zaměstnanec", "Datum mzdy", "Hrubá mzda", "Stav výplaty"],
        ...payments.filter((p) => ids.has(p.employee_id)).map((p) => [nameOf(p.employee_id), p.salary_date, Number(p.gross_salary), PAYROLL_STATUS_LABELS[p.status as PayrollStatus] ?? p.status]),
      ]), "Výplaty");
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
        ["Měsíc", `Hrubé mzdy ${chartYear}`, `Hrubé mzdy ${chartYear - 1}`],
        ...PAYROLL_MONTHS.map((label, i) => [label, monthly[i] ?? 0, previous[i] ?? 0]),
        ["Celkem", yoy.current, yoy.previous],
      ]), `Souhrn ${chartYear}`);
      XLSX.writeFile(workbook, `zamestnanci-${today()}.xlsx`);
    } catch { toast.error("Excel se nepodařilo vytvořit."); } finally { setExporting(null); }
  };
  const exportPdf = async () => {
    if (!reportRef.current) return;
    setExporting("pdf");
    try { await downloadElementAsPdf(reportRef.current, `zamestnanci-${today()}.pdf`); }
    catch { toast.error("PDF se nepodařilo vytvořit."); } finally { setExporting(null); }
  };

  const loading = employeesQuery.isLoading || paymentsQuery.isLoading;
  const loadError = employeesQuery.error || paymentsQuery.error;
  const setField = (key: keyof PersonForm, value: string) => personDialog && setPersonDialog({ ...personDialog, form: { ...personDialog.form, [key]: value } });

  return <AppShell>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-3xl font-bold">Zaměstnanci</h1>
        <p className="mt-2 text-muted-foreground">Osobní údaje, historie výplat a vývoj mezd. Výplaty se automaticky propíšou do přehledu mezd.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" asChild><Link to="/mzdy">Přehled mezd</Link></Button>
        <Button onClick={() => setPersonDialog({ id: null, form: blankPerson() })}><Plus />Přidat zaměstnance</Button>
      </div>
    </div>

    <div className="mb-4 flex flex-wrap items-center gap-2">
      <div className="relative min-w-[220px] flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input aria-label="Hledat zaměstnance" className="pl-9" placeholder="Hledat podle jména, pozice, e-mailu, telefonu…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <Button variant="outline" disabled={exporting !== null || loading} onClick={exportXlsx}><FileSpreadsheet />{exporting === "xlsx" ? "Ukládám…" : "Export Excel"}</Button>
      <Button variant="outline" disabled={exporting !== null || loading} onClick={exportPdf}><FileDown />{exporting === "pdf" ? "Ukládám…" : "Export PDF"}</Button>
      <Button variant="outline" onClick={() => window.print()}><Printer />Tisk</Button>
    </div>

    <div ref={reportRef} className="print-area vat-report space-y-6">
      <Card className="shadow-card">
        <CardHeader className="flex-row items-center justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="text-lg">Seznam zaměstnanců</CardTitle>
            <CardDescription>{filtered.length} z {employees.length} zaměstnanců · {payments.length} výplat celkem</CardDescription>
          </div>
          <Users className="h-5 w-5 shrink-0 text-primary" />
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {loading ? <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div> : loadError ? <p role="alert" className="p-6 text-sm text-destructive">Zaměstnance se nepodařilo načíst.</p> : <table className="w-full min-w-[820px] text-sm">
            <thead className="border-b bg-muted/50 text-left text-muted-foreground">
              <tr><th className="px-4 py-3">Zaměstnanec</th><th className="px-4 py-3">Kontakt</th><th className="px-4 py-3">Nástup</th><th className="px-4 py-3 text-right">Základní mzda</th><th className="px-4 py-3">Poslední výplata</th><th className="px-4 py-3 print:hidden" /></tr>
            </thead>
            <tbody>
              {filtered.map((e) => {
                const last = paymentsByEmployee.get(e.id)?.[0];
                const count = paymentsByEmployee.get(e.id)?.length ?? 0;
                return <tr key={e.id} className="border-b last:border-0 align-top">
                  <td className="px-4 py-3"><div className="font-medium">{e.name}</div>{e.position && <div className="text-xs text-muted-foreground">{e.position}</div>}</td>
                  <td className="px-4 py-3 text-xs"><div>{e.email ?? "—"}</div><div className="text-muted-foreground">{e.phone ?? ""}</div></td>
                  <td className="px-4 py-3 whitespace-nowrap">{e.start_date ? formatDate(e.start_date) : "—"}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">{formatCurrency(Number(e.gross_salary))}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{last ? <>{formatDate(last.salary_date)} · {formatCurrency(Number(last.gross_salary))}<div className="text-xs text-muted-foreground">{count} výplat · {PAYROLL_STATUS_LABELS[last.status as PayrollStatus] ?? last.status}</div></> : "—"}</td>
                  <td className="employee-report-actions px-4 py-3 text-right whitespace-nowrap print:hidden">
                    <Button variant="ghost" size="sm" onClick={() => openHistory(e)}><History />Výplaty</Button>
                    <Button variant="ghost" size="icon" aria-label={`Upravit ${e.name}`} onClick={() => openEdit(e)}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" aria-label={`Smazat ${e.name}`} disabled={removePerson.isPending} onClick={() => { if (window.confirm(`Opravdu smazat ${e.name} i všechny jeho výplaty?`)) removePerson.mutate(e.id); }}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </td>
                </tr>;
              })}
              {!filtered.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">{employees.length ? "Hledání neodpovídá žádný zaměstnanec." : "Zatím nemáte žádné zaměstnance. Přidejte prvního tlačítkem Přidat zaměstnance."}</td></tr>}
            </tbody>
          </table>}
        </CardContent>
      </Card>

      <Card className="shadow-card">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="text-lg">Přehled a vývoj mezd</CardTitle>
            <CardDescription>Hrubé mzdy podle měsíců · {yearPaymentCount} výplat v roce {chartYear}</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="chart-year">Rok</Label>
            <Input id="chart-year" type="number" min="2000" max="2100" className="w-24" value={chartYear} onChange={(e) => { const y = Number(e.target.value); if (Number.isInteger(y) && y >= 2000 && y <= 2100) setChartYear(y); }} />
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border p-4"><p className="text-xs text-muted-foreground">Celkem {chartYear}</p><p className="text-xl font-semibold tabular-nums">{formatCurrency(yoy.current)}</p></div>
            <div className="rounded-lg border p-4"><p className="text-xs text-muted-foreground">Celkem {chartYear - 1}</p><p className="text-xl font-semibold tabular-nums">{formatCurrency(yoy.previous)}</p></div>
            <div className="rounded-lg border p-4"><p className="text-xs text-muted-foreground">Meziroční změna</p><p className="text-xl font-semibold tabular-nums">{yoy.changePercent === null ? "—" : `${yoy.changePercent > 0 ? "+" : ""}${yoy.changePercent.toLocaleString("cs-CZ")} %`}</p></div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} width={70} tickFormatter={(v: number) => `${Math.round(v / 1000)} tis.`} />
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                <Legend />
                <Bar dataKey={String(chartYear - 1)} fill="var(--muted-foreground)" radius={[4, 4, 0, 0]} />
                <Bar dataKey={String(chartYear)} fill="var(--primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="border-b text-left text-muted-foreground"><tr><th className="py-2">Měsíc</th><th className="py-2 text-right">{chartYear}</th><th className="py-2 text-right">{chartYear - 1}</th></tr></thead>
              <tbody>{PAYROLL_MONTHS.map((label, i) => <tr key={label} className="border-b last:border-0"><td className="py-1.5">{label}</td><td className="py-1.5 text-right tabular-nums">{formatCurrency(monthly[i] ?? 0)}</td><td className="py-1.5 text-right tabular-nums text-muted-foreground">{formatCurrency(previous[i] ?? 0)}</td></tr>)}</tbody>
            </table>
          </div>
        </CardContent>
      </Card>
      <section className="employee-export-history hidden">
        <h2 className="mb-4 text-xl font-semibold">Historie výplat</h2>
        <table className="w-full text-sm">
          <thead className="border-b text-left"><tr><th className="py-2">Zaměstnanec</th><th>Datum mzdy</th><th className="text-right">Hrubá mzda</th><th className="pl-4">Stav výplaty</th></tr></thead>
          <tbody>{payments.filter((p) => filtered.some((e) => e.id === p.employee_id)).map((p) => <tr key={p.id} className="border-b"><td className="py-2">{nameOf(p.employee_id)}</td><td>{formatDate(p.salary_date)}</td><td className="text-right">{formatCurrency(Number(p.gross_salary))}</td><td className="pl-4">{PAYROLL_STATUS_LABELS[p.status as PayrollStatus] ?? p.status}</td></tr>)}</tbody>
        </table>
      </section>
    </div>

    <Dialog open={personDialog !== null} onOpenChange={(open) => { if (!open) setPersonDialog(null); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{personDialog?.id ? "Upravit zaměstnance" : "Přidat zaměstnance"}</DialogTitle>
          <DialogDescription>Osobní údaje a základní hrubá mzda, která se předvyplní u nových výplat.</DialogDescription>
        </DialogHeader>
        {personDialog && <form id="person-form" className="grid gap-4 sm:grid-cols-2" onSubmit={(ev) => { ev.preventDefault(); savePerson.mutate(); }}>
          <div className="space-y-1.5"><Label htmlFor="p-name">Jméno a příjmení</Label><Input id="p-name" required value={personDialog.form.name} onChange={(e) => setField("name", e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="p-position">Pracovní pozice</Label><Input id="p-position" value={personDialog.form.position} onChange={(e) => setField("position", e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="p-email">E-mail</Label><Input id="p-email" type="email" value={personDialog.form.email} onChange={(e) => setField("email", e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="p-phone">Telefon</Label><Input id="p-phone" type="tel" value={personDialog.form.phone} onChange={(e) => setField("phone", e.target.value)} /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="p-address">Adresa</Label><Input id="p-address" value={personDialog.form.address} onChange={(e) => setField("address", e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="p-birth">Datum narození</Label><Input id="p-birth" type="date" value={personDialog.form.birthDate} onChange={(e) => setField("birthDate", e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="p-start">Datum nástupu</Label><Input id="p-start" type="date" value={personDialog.form.startDate} onChange={(e) => setField("startDate", e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="p-gross">Základní hrubá mzda (Kč)</Label><Input id="p-gross" type="number" min="0.01" step="0.01" required value={personDialog.form.grossSalary} onChange={(e) => setField("grossSalary", e.target.value)} /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="p-note">Poznámka</Label><Textarea id="p-note" rows={2} value={personDialog.form.note} onChange={(e) => setField("note", e.target.value)} /></div>
        </form>}
        <DialogFooter>
          <Button variant="outline" onClick={() => setPersonDialog(null)}>Zrušit</Button>
          <Button type="submit" form="person-form" disabled={savePerson.isPending}>{savePerson.isPending ? "Ukládám…" : "Uložit"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog open={historyEmployee !== null} onOpenChange={(open) => { if (!open) setHistoryId(null); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Historie výplat — {historyEmployee?.name}</DialogTitle>
          <DialogDescription>{historyPayments.length} výplat · celkem {formatCurrency(historyPayments.reduce((s, p) => s + Number(p.gross_salary), 0))}</DialogDescription>
        </DialogHeader>
        <form className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]" onSubmit={(ev) => { ev.preventDefault(); addPayment.mutate(); }}>
          <div className="space-y-1.5"><Label htmlFor="pay-gross">Hrubá mzda (Kč)</Label><Input id="pay-gross" type="number" min="0.01" step="0.01" required value={payment.grossSalary} onChange={(e) => setPayment({ ...payment, grossSalary: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="pay-date">Datum mzdy</Label><Input id="pay-date" type="date" required value={payment.salaryDate} onChange={(e) => setPayment({ ...payment, salaryDate: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>Stav výplaty</Label>
            <Select value={payment.status} onValueChange={(s) => setPayment({ ...payment, status: s as PayrollStatus })}>
              <SelectTrigger aria-label="Stav nové výplaty"><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(PAYROLL_STATUS_LABELS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <Button type="submit" disabled={addPayment.isPending}><Plus />Přidat výplatu</Button>
        </form>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="border-b text-left text-muted-foreground"><tr><th className="py-2">Datum mzdy</th><th className="py-2 text-right">Hrubá mzda</th><th className="py-2 pl-4">Stav výplaty</th><th /></tr></thead>
            <tbody>
              {historyPayments.map((p) => <tr key={p.id} className="border-b last:border-0">
                <td className="py-2 whitespace-nowrap">{formatDate(p.salary_date)}</td>
                <td className="py-2 text-right tabular-nums">{formatCurrency(Number(p.gross_salary))}</td>
                <td className="py-2 pl-4">
                  <Select value={p.status} disabled={changeStatus.isPending} onValueChange={(s) => changeStatus.mutate({ id: p.id, status: s as PayrollStatus })}>
                    <SelectTrigger className="w-36" aria-label={`Stav výplaty ${p.salary_date}`}><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.entries(PAYROLL_STATUS_LABELS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
                  </Select>
                </td>
                <td className="py-2 text-right"><Button variant="ghost" size="icon" aria-label={`Smazat výplatu ${p.salary_date}`} disabled={removePayment.isPending} onClick={() => { if (window.confirm("Opravdu smazat tuto výplatu?")) removePayment.mutate(p.id); }}><Trash2 className="h-4 w-4 text-destructive" /></Button></td>
              </tr>)}
              {!historyPayments.length && <tr><td colSpan={4} className="py-8 text-center text-muted-foreground">Zatím žádné výplaty.</td></tr>}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  </AppShell>;
}
