import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { formatCurrency, formatDate } from "@/lib/invoice-utils";
import { PAYROLL_STATUS_LABELS, type PayrollStatus } from "@/lib/payroll";

export const Route = createFileRoute("/zamestnanci")({
  head: () => ({ meta: [
    { title: "Zaměstnanci a mzdy — Accountrix" },
    { name: "description", content: "Evidence zaměstnanců, hrubých mezd, dat a stavů výplat s automatickým přehledem mezd." },
    { property: "og:title", content: "Zaměstnanci a mzdy — Accountrix" },
    { property: "og:description", content: "Zadejte zaměstnance, mzdu a stav výplaty; záznam se automaticky objeví v měsíčním přehledu mezd." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: EmployeesPage,
});

const today = () => new Date().toISOString().slice(0, 10);
const blankForm = () => ({ name: "", grossSalary: "", salaryDate: today(), status: "pripravena" as PayrollStatus });

function EmployeesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(blankForm);
  const { data: employees = [], isLoading, error } = useQuery({
    queryKey: ["employees"],
    queryFn: async () => {
      const { data, error: queryError } = await supabase.from("employees").select("*").order("salary_date", { ascending: false }).order("name");
      if (queryError) throw queryError;
      return data;
    },
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["employees"] });

  const add = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Nejste přihlášeni.");
      const grossSalary = Number(form.grossSalary.replace(",", ".").replace(/\s/g, ""));
      if (!form.name.trim() || !Number.isFinite(grossSalary) || grossSalary <= 0 || !form.salaryDate) {
        throw new Error("Vyplňte jméno, kladnou hrubou mzdu a datum.");
      }
      const { error: insertError } = await supabase.from("employees").insert({
        user_id: user.id,
        name: form.name.trim(),
        gross_salary: grossSalary,
        salary_date: form.salaryDate,
        status: form.status,
      });
      if (insertError) throw insertError;
    },
    onSuccess: () => {
      setForm(blankForm());
      refresh();
      toast.success("Zaměstnanec byl uložen a mzda se objevila v přehledu.");
    },
    onError: (saveError) => toast.error(saveError instanceof Error ? saveError.message : "Zaměstnance se nepodařilo uložit."),
  });

  const changeStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: PayrollStatus }) => {
      const { error: updateError } = await supabase.from("employees").update({ status }).eq("id", id);
      if (updateError) throw updateError;
    },
    onSuccess: () => { refresh(); toast.success("Stav výplaty byl změněn."); },
    onError: () => toast.error("Stav výplaty se nepodařilo změnit."),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error: deleteError } = await supabase.from("employees").delete().eq("id", id);
      if (deleteError) throw deleteError;
    },
    onSuccess: () => { refresh(); toast.success("Záznam byl smazán."); },
    onError: () => toast.error("Záznam se nepodařilo smazat."),
  });

  const totalGross = employees.reduce((sum, employee) => sum + Number(employee.gross_salary), 0);

  return <AppShell>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-3xl font-bold">Zaměstnanci</h1>
        <p className="mt-2 text-muted-foreground">Evidence mezd a stavů výplat. Záznamy se automaticky propíšou do přehledu mezd.</p>
      </div>
      <Button variant="outline" asChild><Link to="/mzdy">Otevřít přehled mezd</Link></Button>
    </div>

    <Card className="mb-6 shadow-card">
      <CardHeader>
        <CardTitle className="text-lg">Přidat zaměstnance a mzdu</CardTitle>
        <CardDescription>Datum určuje měsíc, ve kterém se mzda zobrazí v přehledu.</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(180px,1.4fr)_minmax(150px,1fr)_170px_170px_auto]" onSubmit={(event) => { event.preventDefault(); add.mutate(); }}>
          <div className="space-y-1.5">
            <Label htmlFor="employee-name">Jméno zaměstnance</Label>
            <Input id="employee-name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Jana Nováková" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="employee-gross">Hrubá mzda (Kč)</Label>
            <Input id="employee-gross" type="number" inputMode="decimal" min="0.01" step="0.01" required value={form.grossSalary} onChange={(event) => setForm({ ...form, grossSalary: event.target.value })} placeholder="40 000" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="employee-date">Datum mzdy</Label>
            <Input id="employee-date" type="date" required value={form.salaryDate} onChange={(event) => setForm({ ...form, salaryDate: event.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Stav výplaty</Label>
            <Select value={form.status} onValueChange={(status) => setForm({ ...form, status: status as PayrollStatus })}>
              <SelectTrigger aria-label="Stav výplaty nového zaměstnance"><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(PAYROLL_STATUS_LABELS).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <Button type="submit" disabled={add.isPending}><Plus />{add.isPending ? "Ukládám…" : "Přidat"}</Button>
        </form>
      </CardContent>
    </Card>

    <Card className="shadow-card">
      <CardHeader className="flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-lg">Evidované mzdy</CardTitle>
          <CardDescription>{employees.length} záznamů · hrubé mzdy celkem {formatCurrency(totalGross)}</CardDescription>
        </div>
        <Users className="h-5 w-5 text-primary" />
      </CardHeader>
      <CardContent className="overflow-x-auto p-0">
        {isLoading ? <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div> : error ? <p role="alert" className="p-6 text-sm text-destructive">Zaměstnance se nepodařilo načíst.</p> : <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b bg-muted/50 text-left text-muted-foreground">
            <tr><th className="px-4 py-3">Zaměstnanec</th><th className="px-4 py-3">Datum mzdy</th><th className="px-4 py-3 text-right">Hrubá mzda</th><th className="px-4 py-3">Stav výplaty</th><th /></tr>
          </thead>
          <tbody>
            {employees.map((employee) => <tr key={employee.id} className="border-b last:border-0">
              <td className="px-4 py-2 font-medium">{employee.name}</td>
              <td className="px-4 py-2 whitespace-nowrap">{formatDate(employee.salary_date)}</td>
              <td className="px-4 py-2 text-right whitespace-nowrap tabular-nums">{formatCurrency(Number(employee.gross_salary))}</td>
              <td className="px-4 py-2">
                <Select value={employee.status} disabled={changeStatus.isPending} onValueChange={(status) => changeStatus.mutate({ id: employee.id, status: status as PayrollStatus })}>
                  <SelectTrigger className="w-36" aria-label={`Stav výplaty — ${employee.name}`}><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(PAYROLL_STATUS_LABELS).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
                </Select>
              </td>
              <td className="px-4 py-2 text-right"><Button variant="ghost" size="icon" aria-label={`Smazat ${employee.name}`} disabled={remove.isPending} onClick={() => { if (window.confirm(`Opravdu smazat záznam ${employee.name}?`)) remove.mutate(employee.id); }}><Trash2 className="h-4 w-4 text-destructive" /></Button></td>
            </tr>)}
            {!employees.length && <tr><td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">Zatím nemáte žádné zaměstnance. Přidejte první mzdu formulářem výše.</td></tr>}
          </tbody>
        </table>}
      </CardContent>
    </Card>
    <div className="mt-4 text-xs text-muted-foreground">Stav <Badge variant="secondary">Vyplacena</Badge> slouží pouze pro evidenci; aplikace sama platbu neodesílá.</div>
  </AppShell>;
}
