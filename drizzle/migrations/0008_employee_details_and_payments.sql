ALTER TABLE public.employees
  ADD COLUMN position text,
  ADD COLUMN email text,
  ADD COLUMN phone text,
  ADD COLUMN address text,
  ADD COLUMN birth_date date,
  ADD COLUMN start_date date,
  ADD COLUMN note text;

CREATE TABLE public.employee_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  gross_salary numeric(12,2) NOT NULL CHECK (gross_salary > 0),
  salary_date date NOT NULL,
  status text NOT NULL DEFAULT 'pripravena' CHECK (status IN ('pripravena','schvalena','vyplacena')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.employee_payments TO authenticated;
GRANT ALL ON public.employee_payments TO service_role;
ALTER TABLE public.employee_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own employee payments" ON public.employee_payments FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE INDEX employee_payments_user_date_idx ON public.employee_payments (user_id, salary_date);
CREATE INDEX employee_payments_employee_idx ON public.employee_payments (employee_id);

INSERT INTO public.employee_payments (user_id, employee_id, gross_salary, salary_date, status)
SELECT user_id, id, gross_salary, salary_date, status FROM public.employees WHERE gross_salary > 0;

COMMENT ON COLUMN public.employees.gross_salary IS 'DEPRECATED: replaced by employee_payments.gross_salary (kept as default salary)';
COMMENT ON COLUMN public.employees.salary_date IS 'DEPRECATED: replaced by employee_payments.salary_date';
COMMENT ON COLUMN public.employees.status IS 'DEPRECATED: replaced by employee_payments.status';