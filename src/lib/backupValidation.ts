import { MAX_LOAN_AMOUNT, MAX_LOAN_ANNUAL_RATE, MAX_LOAN_TERM_MONTHS } from "./calculations";
import { creditCardScheduledMonths, installmentEndMonth, installmentPayments, isCreditCardScheduleValid } from "./creditCards";
import { isValidRepaymentInput, repaymentForMonth, type RepaymentInput, type RepaymentPlan } from "./repaymentPlans";

type Row = Record<string, unknown>;

export interface BackupTables {
  loans: Row | null;
  savingsGoal: Row | null;
  budgets: Row[];
  expenses: Row[];
  recurringExpenses: Row[];
  autoDeposits: Row[];
  transactions: Row[];
  repaymentPlans: Row[];
  repaymentPayments: Row[];
}

function isObject(v: unknown): v is Row {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function isValidMonth(v: unknown): boolean {
  return typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
}

function isValidDate(v: unknown): boolean {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const date = new Date(`${v}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === v;
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function isInteger(v: unknown): v is number {
  return isFiniteNumber(v) && Number.isSafeInteger(v);
}

function isBinaryFlag(v: unknown): v is 0 | 1 {
  return v === 0 || v === 1;
}

function requiredString(row: Row, key: string): boolean {
  return typeof row[key] === "string";
}

function optionalString(row: Row, key: string): boolean {
  return row[key] === undefined || typeof row[key] === "string";
}

function optionalId(row: Row): boolean {
  return row.id === undefined || (isInteger(row.id) && row.id > 0);
}

function validateLoans(row: Row): string | null {
  for (const key of ["cc2_balance", "cc2_apr", "cc2_payment", "cc2_months_paid"]) {
    const value = row[key];
    if (value === undefined) continue; // Older rows have only the first card.
    if (!isFiniteNumber(value) || value < 0 ||
        (key === "cc2_months_paid" ? !Number.isSafeInteger(value) || value > MAX_LOAN_TERM_MONTHS : key !== "cc2_apr" && value > MAX_LOAN_AMOUNT)) {
      return `loans.${key} invalid`;
    }
  }
  for (const prefix of ["cc", "cc2"]) {
    const start = row[`${prefix}_start_month`];
    const end = row[`${prefix}_end_month`];
    if ((start != null && typeof start !== "string") || (end != null && typeof end !== "string") ||
        !isCreditCardScheduleValid({ startMonth: typeof start === "string" ? start : null, endMonth: typeof end === "string" ? end : null })) {
      return `loans.${prefix} schedule invalid`;
    }
    const planMode = row[`${prefix}_plan_mode`] ?? null;
    const installments = row[`${prefix}_installments`] ?? 0;
    if (planMode !== null && planMode !== "installment") return `loans.${prefix} plan mode invalid`;
    if (!isInteger(installments) || installments < 0 || installments > MAX_LOAN_TERM_MONTHS) return `loans.${prefix} installments invalid`;
    if (planMode === null && installments !== 0) return `loans.${prefix} plan incomplete`;
    if (planMode === "installment") {
      const balance = row[`${prefix}_balance`];
      const payment = row[`${prefix}_payment`];
      const apr = row[`${prefix}_apr`];
      const monthsPaid = row[`${prefix}_months_paid`];
      const amounts = installmentPayments({ balance: typeof balance === "number" ? balance : NaN, installments });
      if (!amounts || typeof start !== "string" || end !== installmentEndMonth(start, installments) ||
          apr !== 0 || !isFiniteNumber(payment) || Math.round(payment * 100) !== Math.round(amounts.regular * 100) ||
          !isInteger(monthsPaid) || monthsPaid > installments) return `loans.${prefix} plan invalid`;
    }
  }
  if (!optionalString(row, "cc2_name")) return "loans.cc2_name invalid";
  if (row.id !== undefined && row.id !== 1) return "loans.id must be 1";
  for (const key of ["loan_amount", "loan_rate", "loan_payment", "cc_balance", "cc_apr", "cc_payment"]) {
    if (!isFiniteNumber(row[key])) return `loans.${key} invalid`;
    if (row[key] < 0) return `loans.${key} must be non-negative`;
  }
  for (const key of ["loan_term", "loan_payment_day", "loan_months_paid", "cc_months_paid"]) {
    if (!isInteger(row[key])) return `loans.${key} invalid`;
  }
  if (Number(row.loan_term) < 0 || Number(row.loan_months_paid) < 0 || Number(row.cc_months_paid) < 0) {
    return "loans month counts must be non-negative";
  }
  if (Number(row.loan_payment_day) < 1 || Number(row.loan_payment_day) > 31) {
    return "loans.loan_payment_day invalid";
  }
  if (Number(row.loan_term) > MAX_LOAN_TERM_MONTHS || Number(row.loan_months_paid) > MAX_LOAN_TERM_MONTHS ||
      Number(row.cc_months_paid) > MAX_LOAN_TERM_MONTHS || Number(row.loan_rate) > MAX_LOAN_ANNUAL_RATE ||
      Number(row.loan_amount) > MAX_LOAN_AMOUNT || Number(row.loan_payment) > MAX_LOAN_AMOUNT) {
    return "loans values out of range";
  }
  if (row.loan_start_date !== null && row.loan_start_date !== undefined && !isValidDate(row.loan_start_date)) return "loans.loan_start_date invalid";
  if (!optionalString(row, "loan_name") || !optionalString(row, "cc_name")) return "loans names invalid";
  const mode = row.loan_schedule_mode ?? null;
  const start = row.loan_start_month ?? null;
  const end = row.loan_end_month ?? null;
  if (mode !== null && mode !== "count" && mode !== "dates") return "loans.loan_schedule_mode invalid";
  if ((start !== null && typeof start !== "string") || (end !== null && typeof end !== "string") ||
      !isCreditCardScheduleValid({ startMonth: typeof start === "string" ? start : null, endMonth: typeof end === "string" ? end : null })) return "loans.loan schedule invalid";
  if (mode !== null && (start === null || end === null || Number(row.loan_term) <= 0 || Number(row.loan_months_paid) > Number(row.loan_term))) return "loans.loan schedule incomplete";
  if (mode === "dates" && typeof start === "string" && typeof end === "string" &&
      creditCardScheduledMonths({ startMonth: start, endMonth: end }) !== row.loan_term) return "loans.loan schedule duration invalid";
  return null;
}

function validateSavingsGoal(row: Row): string | null {
  if (row.id !== undefined && row.id !== 1) return "savingsGoal.id must be 1";
  if (!isFiniteNumber(row.goal_amount) || !isFiniteNumber(row.salary)) return "savingsGoal numeric fields invalid";
  if (row.goal_amount < 0 || row.salary < 0) return "savingsGoal amounts must be non-negative";
  return null;
}

function validateBudget(row: Row): string | null {
  if (!optionalId(row) || !isValidMonth(row.month) || !isFiniteNumber(row.income)) return "budget fields invalid";
  if (row.income < 0) return "budget.income must be non-negative";
  if (!isFiniteNumber(row.savings_goal) || row.savings_goal < 0 || row.savings_goal > Number.MAX_SAFE_INTEGER / 100) return "budget.savings_goal invalid";
  if (row.loan_paid !== undefined && !isBinaryFlag(row.loan_paid)) return "budget.loan_paid invalid";
  if (row.cc_paid !== undefined && !isBinaryFlag(row.cc_paid)) return "budget.cc_paid invalid";
  if (row.cc2_paid !== undefined && !isBinaryFlag(row.cc2_paid)) return "budget.cc2_paid invalid";
  if (row.loan_counter_incremented !== undefined && row.loan_counter_incremented !== null &&
      !isBinaryFlag(row.loan_counter_incremented)) return "budget.loan_counter_incremented invalid";
  if (!optionalString(row, "updated_at")) return "budget.updated_at invalid";
  return null;
}

function validateExpense(row: Row): string | null {
  if (!optionalId(row) || !requiredString(row, "category") || !isFiniteNumber(row.amount)) return "expense fields invalid";
  if (row.amount < 0) return "expense.amount must be non-negative";
  if (!isInteger(row.budget_id) || row.budget_id <= 0) return "expense.budget_id invalid";
  for (const key of ["paid", "is_recurring"]) if (row[key] !== undefined && !isBinaryFlag(row[key])) return `expense.${key} invalid`;
  return null;
}

function validateRecurringExpense(row: Row): string | null {
  return !optionalId(row) || !requiredString(row, "category") || !isFiniteNumber(row.amount) || row.amount < 0 ? "recurring expense fields invalid" : null;
}

function validateAutoDeposit(row: Row): string | null {
  return !isValidMonth(row.month) || !isFiniteNumber(row.amount) || row.amount < 0 || !optionalString(row, "description") ? "auto deposit fields invalid" : null;
}

function validateTransaction(row: Row): string | null {
  if (!optionalId(row) || (row.type !== "deposit" && row.type !== "purchase") || !requiredString(row, "description") || !isFiniteNumber(row.amount)) return "transaction fields invalid";
  if (row.amount < 0) return "transaction.amount must be non-negative";
  if (!isValidDate(row.date) && !isValidMonth(row.date)) return "transaction.date invalid";
  return null;
}

/** Validate the budget tables of a Monthly backup, including their cross-references. */
export function validateTables(tables: Row): { ok: true; data: BackupTables } | { ok: false; error: string } {
  const arrays = ["budgets", "expenses", "recurringExpenses", "autoDeposits", "transactions", "repaymentPlans", "repaymentPayments"] as const;
  for (const key of arrays) if (!Array.isArray(tables[key])) return { ok: false, error: `tables.${key} must be array` };

  if (tables.loans !== null && (!isObject(tables.loans) || validateLoans(tables.loans))) return { ok: false, error: "tables.loans invalid" };
  if (tables.savingsGoal !== null && (!isObject(tables.savingsGoal) || validateSavingsGoal(tables.savingsGoal))) return { ok: false, error: "tables.savingsGoal invalid" };

  const validators = { budgets: validateBudget, expenses: validateExpense, recurringExpenses: validateRecurringExpense, autoDeposits: validateAutoDeposit, transactions: validateTransaction } as const;
  for (const [key, validate] of Object.entries(validators)) {
    for (const [index, value] of (tables[key] as unknown[]).entries()) {
      if (!isObject(value)) return { ok: false, error: `tables.${key}[${index}] must be object` };
      const error = validate(value);
      if (error) return { ok: false, error: `tables.${key}[${index}]: ${error}` };
    }
  }

  const budgets = tables.budgets as Row[];
  const budgetMonths = new Set(budgets.map(budget => budget.month as string));
  if (budgetMonths.size !== budgets.length) return { ok: false, error: "Duplicate budget month" };
  const budgetIds = new Set<number>();
  for (const budget of budgets) {
    if (budget.id === undefined) continue;
    if (budgetIds.has(budget.id as number)) return { ok: false, error: "Duplicate budget ID" };
    budgetIds.add(budget.id as number);
  }
  for (const expense of tables.expenses as Row[]) {
    if (!budgetIds.has(expense.budget_id as number)) return { ok: false, error: "Expense references a missing budget" };
  }
  const autoDepositMonths = (tables.autoDeposits as Row[]).map(row => row.month as string);
  if (new Set(autoDepositMonths).size !== autoDepositMonths.length) return { ok: false, error: "Duplicate auto deposit month" };

  const planIds = new Set<number>();
  const plansById = new Map<number, RepaymentPlan>();
  for (const row of tables.repaymentPlans as unknown[]) {
    if (!isObject(row) || !isInteger(row.id) || row.id <= 0 || planIds.has(row.id)) return { ok: false, error: "Invalid or duplicate repayment plan ID" };
    if ((row.end_month !== null && typeof row.end_month !== "string") || !isBinaryFlag(row.unbounded)) return { ok: false, error: "Invalid repayment schedule" };
    const plan: RepaymentInput = {
      kind: row.kind === "loan" || row.kind === "card" ? row.kind : "loan",
      name: row.name as string,
      amount: row.amount as number,
      apr: row.apr as number,
      payment: row.payment as number,
      term: row.term as number,
      monthsPaid: row.months_paid as number,
      startMonth: row.start_month as string,
      endMonth: typeof row.end_month === "string" ? row.end_month : null,
      unbounded: row.unbounded === 1,
    };
    if ((row.kind !== "loan" && row.kind !== "card") || !isValidRepaymentInput(plan)) return { ok: false, error: "Invalid repayment plan" };
    planIds.add(row.id);
    plansById.set(row.id, { id: row.id, ...plan });
  }
  const paymentKeys = new Set<string>();
  const countedByPlan = new Map<number, number>();
  for (const row of tables.repaymentPayments as unknown[]) {
    if (!isObject(row) || !isInteger(row.plan_id) || !planIds.has(row.plan_id) || !isValidMonth(row.month) || !isBinaryFlag(row.counted)) return { ok: false, error: "Invalid repayment payment" };
    const plan = plansById.get(row.plan_id);
    if (!plan || repaymentForMonth(plan, row.month as string) <= 0 || !budgetMonths.has(row.month as string)) return { ok: false, error: "Repayment payment is outside its schedule or budget" };
    const key = `${row.plan_id}:${row.month}`;
    if (paymentKeys.has(key)) return { ok: false, error: "Duplicate repayment payment" };
    paymentKeys.add(key);
    countedByPlan.set(row.plan_id, (countedByPlan.get(row.plan_id) ?? 0) + row.counted);
  }
  for (const [id, counted] of countedByPlan) {
    if (counted > (plansById.get(id)?.monthsPaid ?? 0)) return { ok: false, error: "Repayment counter is inconsistent" };
  }

  return { ok: true, data: tables as unknown as BackupTables };
}
