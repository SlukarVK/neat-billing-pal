CREATE TABLE public.employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  gross_salary numeric NOT NULL DEFAULT 0 CHECK (gross_salary >= 0),
  salary_date date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'pripravena' CHECK (status IN ('pripravena', 'schvalena', 'vyplacena')),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.employees TO authenticated;
GRANT ALL ON public.employees TO service_role;

ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own employees"
ON public.employees FOR ALL TO authenticated
USING ((select auth.uid()) = user_id)
WITH CHECK ((select auth.uid()) = user_id);

CREATE INDEX employees_user_salary_date_idx ON public.employees (user_id, salary_date);