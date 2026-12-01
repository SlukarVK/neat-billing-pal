export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      accounting_entries: {
        Row: {
          account: string
          amount: number
          created_at: string
          description: string
          direction: string
          entry_date: string
          id: string
          invoice_id: string | null
          invoice_number: string | null
          is_auto: boolean
          received_invoice_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account: string
          amount?: number
          created_at?: string
          description: string
          direction?: string
          entry_date?: string
          id?: string
          invoice_id?: string | null
          invoice_number?: string | null
          is_auto?: boolean
          received_invoice_id?: string | null
          user_id: string
        }
        Update: {
          account?: string
          amount?: number
          created_at?: string
          description?: string
          direction?: string
          entry_date?: string
          id?: string
          invoice_id?: string | null
          invoice_number?: string | null
          is_auto?: boolean
          received_invoice_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounting_entries_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_entries_received_invoice_id_fkey"
            columns: ["received_invoice_id"]
            isOneToOne: false
            referencedRelation: "received_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      company_accounts: {
        Row: {
          account: string
          category: string
          created_at: string
          id: string
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account: string
          category?: string
          created_at?: string
          id?: string
          name: string
          user_id: string
        }
        Update: {
          account?: string
          category?: string
          created_at?: string
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      company_profiles: {
        Row: {
          address: string | null
          bank_account: string | null
          company_name: string
          created_at: string
          default_note: string | null
          dic: string | null
          email: string | null
          iban: string | null
          ico: string | null
          invoice_footer: string | null
          invoice_header_note: string | null
          logo_url: string | null
          pdf_accent: string
          pdf_layout: string
          pdf_show_logo: boolean
          phone: string | null
          swift: string | null
          updated_at: string
          user_id: string
          vat_payer: boolean
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          bank_account?: string | null
          company_name?: string
          created_at?: string
          default_note?: string | null
          dic?: string | null
          email?: string | null
          iban?: string | null
          ico?: string | null
          invoice_footer?: string | null
          invoice_header_note?: string | null
          logo_url?: string | null
          pdf_accent?: string
          pdf_layout?: string
          pdf_show_logo?: boolean
          phone?: string | null
          swift?: string | null
          updated_at?: string
          user_id: string
          vat_payer?: boolean
          website?: string | null
        }
        Update: {
          address?: string | null
          bank_account?: string | null
          company_name?: string
          created_at?: string
          default_note?: string | null
          dic?: string | null
          email?: string | null
          iban?: string | null
          ico?: string | null
          invoice_footer?: string | null
          invoice_header_note?: string | null
          logo_url?: string | null
          pdf_accent?: string
          pdf_layout?: string
          pdf_show_logo?: boolean
          phone?: string | null
          swift?: string | null
          updated_at?: string
          user_id?: string
          vat_payer?: boolean
          website?: string | null
        }
        Relationships: []
      }
      employee_payments: {
        Row: {
          created_at: string
          employee_id: string
          gross_salary: number
          id: string
          salary_date: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id: string
          gross_salary: number
          id?: string
          salary_date: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          gross_salary?: number
          id?: string
          salary_date?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_payments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          address: string | null
          birth_date: string | null
          created_at: string
          email: string | null
          gross_salary: number
          id: string
          name: string
          note: string | null
          phone: string | null
          position: string | null
          salary_date: string
          start_date: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          birth_date?: string | null
          created_at?: string
          email?: string | null
          gross_salary?: number
          id?: string
          name: string
          note?: string | null
          phone?: string | null
          position?: string | null
          salary_date?: string
          start_date?: string | null
          status?: string
          user_id: string
        }
        Update: {
          address?: string | null
          birth_date?: string | null
          created_at?: string
          email?: string | null
          gross_salary?: number
          id?: string
          name?: string
          note?: string | null
          phone?: string | null
          position?: string | null
          salary_date?: string
          start_date?: string | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      invoice_items: {
        Row: {
          created_at: string
          description: string
          id: string
          invoice_id: string
          item_type: string
          quantity: number
          unit: string
          unit_price: number
          user_id: string
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          invoice_id: string
          item_type?: string
          quantity?: number
          unit?: string
          unit_price?: number
          user_id: string
          vat_rate?: number
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          invoice_id?: string
          item_type?: string
          quantity?: number
          unit?: string
          unit_price?: number
          user_id?: string
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          bank_account: string | null
          client_address: string | null
          client_dic: string | null
          client_email: string | null
          client_ico: string | null
          client_name: string
          client_phone: string | null
          client_vat_payer: boolean
          created_at: string
          currency: string
          due_date: string
          id: string
          invoice_number: string
          issue_date: string
          note: string | null
          paid_date: string | null
          payment_method: string
          sent_at: string | null
          status: string
          subtotal: number
          taxable_date: string
          total: number
          updated_at: string
          user_id: string
          variable_symbol: string | null
          vat_account: string
          vat_amount: number
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          bank_account?: string | null
          client_address?: string | null
          client_dic?: string | null
          client_email?: string | null
          client_ico?: string | null
          client_name: string
          client_phone?: string | null
          client_vat_payer?: boolean
          created_at?: string
          currency?: string
          due_date?: string
          id?: string
          invoice_number: string
          issue_date?: string
          note?: string | null
          paid_date?: string | null
          payment_method?: string
          sent_at?: string | null
          status?: string
          subtotal?: number
          taxable_date?: string
          total?: number
          updated_at?: string
          user_id: string
          variable_symbol?: string | null
          vat_account?: string
          vat_amount?: number
          vat_rate?: number
        }
        Update: {
          bank_account?: string | null
          client_address?: string | null
          client_dic?: string | null
          client_email?: string | null
          client_ico?: string | null
          client_name?: string
          client_phone?: string | null
          client_vat_payer?: boolean
          created_at?: string
          currency?: string
          due_date?: string
          id?: string
          invoice_number?: string
          issue_date?: string
          note?: string | null
          paid_date?: string | null
          payment_method?: string
          sent_at?: string | null
          status?: string
          subtotal?: number
          taxable_date?: string
          total?: number
          updated_at?: string
          user_id?: string
          variable_symbol?: string | null
          vat_account?: string
          vat_amount?: number
          vat_rate?: number
        }
        Relationships: []
      }
      received_invoices: {
        Row: {
          created_at: string
          description: string | null
          due_date: string | null
          expense_account: string
          id: string
          invoice_number: string
          issue_date: string
          paid: boolean
          paid_date: string | null
          subtotal: number
          supplier_dic: string | null
          supplier_ico: string | null
          supplier_name: string
          taxable_date: string
          total: number
          user_id: string
          vat_account: string
          vat_amount: number
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          due_date?: string | null
          expense_account?: string
          id?: string
          invoice_number: string
          issue_date?: string
          paid?: boolean
          paid_date?: string | null
          subtotal?: number
          supplier_dic?: string | null
          supplier_ico?: string | null
          supplier_name: string
          taxable_date?: string
          total?: number
          user_id: string
          vat_account?: string
          vat_amount?: number
          vat_rate?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          due_date?: string | null
          expense_account?: string
          id?: string
          invoice_number?: string
          issue_date?: string
          paid?: boolean
          paid_date?: string | null
          subtotal?: number
          supplier_dic?: string | null
          supplier_ico?: string | null
          supplier_name?: string
          taxable_date?: string
          total?: number
          user_id?: string
          vat_account?: string
          vat_amount?: number
          vat_rate?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      recalc_invoices_vat: {
        Args: { _ids: string[]; _rate: number }
        Returns: number
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
