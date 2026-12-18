import { actionErrorOptions } from "../../src/lib/actionErrorOptions";
import { Text, TextInput } from "../../src/components/ui/Typography";
import { useCallback, useRef, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { toast } from "sonner-native";
import { Plus, CreditCard, CalendarDays, ChevronDown, Trash2 } from "../../src/components/AppIcons";
import { monthLabel } from "../../src/lib/monthLabel";
import { RepaymentPlanCard, type RepaymentPlanCardInfo } from "../../src/components/RepaymentPlanCard";
import { Button } from "../../src/components/ui/Button";
import { NumberInput } from "../../src/components/NumberInput";
import { DatePicker } from "../../src/components/DatePicker";
import { ConfirmDialog } from "../../src/components/ConfirmDialog";
import { FormDialog } from "../../src/components/ui/FormDialog";
import { useNavigationBarSpace } from "../../src/lib/navigationBarSpace";
import { useThemeColors } from "../../src/lib/theme";
import { addMonths, currentMonth } from "../../src/lib/budget";
import { installmentEndMonth } from "../../src/lib/creditCards";
import { MAX_LOAN_AMOUNT, MAX_LOAN_ANNUAL_RATE, MAX_LOAN_TERM_MONTHS } from "../../src/lib/calculations";
import { formatCurrency } from "../../src/lib/utils";
import { currencySymbol, useCurrency } from "../../src/lib/currency";
import { isValidRepaymentInput, listRepaymentPlans, loanPaymentProblem, repaymentTotals, removeRepaymentPlan, repaymentForMonth, saveRepaymentPlan, type RepaymentInput, type RepaymentKind, type RepaymentPlan } from "../../src/lib/repaymentPlans";

function emptyPlan(kind: RepaymentKind): RepaymentInput {
  return { kind, name: "", amount: 0, apr: 0, payment: 0, term: 0, monthsPaid: 0, startMonth: currentMonth() };
}

export default function LoansScreen() {
  const colors = useThemeColors();
  const navigationSpace = useNavigationBarSpace();
  useCurrency();
  const [plans, setPlans] = useState<RepaymentPlan[]>([]);
  const [draft, setDraft] = useState<RepaymentInput | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [choosingMonth, setChoosingMonth] = useState(false);
  const [startMonthTouched, setStartMonthTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [invalidFields, setInvalidFields] = useState<ReadonlySet<string>>(new Set());
  const [discard, setDiscard] = useState(false);
  const [saveError, setSaveError] = useState("");
  const initialDraft = useRef("");
  const operationRef = useRef(false);
  const readRequestRef = useRef(0);
  const listRef = useRef<FlatList<RepaymentPlan>>(null);

  useFocusEffect(useCallback(() => {
    let active = true;
    const request = ++readRequestRef.current;
    listRepaymentPlans().then((loadedPlans) => { if (active && request === readRequestRef.current) setPlans(loadedPlans); }).catch(() => { if (active && request === readRequestRef.current) toast.error("Failed to load data.", actionErrorOptions); });
    return () => { active = false; };
  }, []));

  const start = (kind: RepaymentKind) => { if (operationRef.current) return; setSaveError(""); setInvalidFields(new Set()); setEditingId(null); setStartMonthTouched(false); const input = emptyPlan(kind); initialDraft.current = JSON.stringify(input); setDraft(input); listRef.current?.scrollToOffset({ offset: 0, animated: true }); };
  const edit = (plan: RepaymentPlan) => {
    if (operationRef.current) return;
    setSaveError(""); setInvalidFields(new Set());
    const { id, ...input } = plan;
    setEditingId(id);
    setStartMonthTouched(true);
    initialDraft.current = JSON.stringify(input);
    setDraft(input);
    listRef.current?.scrollToOffset({ offset: 0, animated: true });

  };
  const update = (change: Partial<RepaymentInput>) => {
    if (!operationRef.current) setDraft((old) => old ? { ...old, ...change } : null);
  };
  const setFieldValidity = (field: string, valid: boolean) => setInvalidFields(current => {
    if (current.has(field) === !valid) return current;
    const next = new Set(current);
    if (valid) next.delete(field); else next.add(field);
    return next;
  });
  const save = async () => {
    if (!draft || operationRef.current) return;
    const problem = loanPaymentProblem(draft);
    if (problem) { setSaveError(problem); return; }
    if (invalidFields.size > 0 || !isValidRepaymentInput(draft)) { setSaveError("Enter a name and a valid payment schedule."); toast.error("Enter a name and a valid payment schedule."); return; }
    operationRef.current = true;
    readRequestRef.current++;
    setSaving(true);
    try {
      const saved = await saveRepaymentPlan(draft, editingId ?? undefined);
      setPlans((current) => [saved, ...current.filter((plan) => plan.id !== saved.id)].sort((a, b) => b.id - a.id));
      setDraft(null);
      setEditingId(null);
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
      toast.success("Payment plan saved");
    } catch {
      setSaveError("Could not save the payment plan."); toast.error("Could not save the payment plan.");
    } finally { operationRef.current = false; setSaving(false); }
  };
  const remove = async () => {
    if (deletingId === null || operationRef.current) return;
    operationRef.current = true;
    readRequestRef.current++;
    setSaving(true);
    try {
      await removeRepaymentPlan(deletingId);
      setPlans((current) => current.filter((plan) => plan.id !== deletingId));
      if (editingId === deletingId) { setDraft(null); setEditingId(null); }
      setDeletingId(null);
      toast.success("Payment plan deleted");
    } catch { toast.error("Could not delete the payment plan.", actionErrorOptions); }
    finally { operationRef.current = false; setSaving(false); }
  };

  const dismissDraft = () => { if (operationRef.current) return; setDraft(null); setEditingId(null); setChoosingMonth(false); setDiscard(false); };
  const closeDraft = () => {
    if (operationRef.current) return;
    if (draft && JSON.stringify(draft) !== initialDraft.current) setDiscard(true);
    else dismissDraft();
  };

  const draftPayment = draft && draft.term > 0 ? repaymentForMonth({ ...draft, id: editingId ?? 0 }, draft.startMonth) : 0;
  const draftEndMonth = draft ? installmentEndMonth(draft.startMonth, draft.term) : null;
  const paymentProblem = draft ? loanPaymentProblem(draft) : null;
  const draftTotals = draft && !paymentProblem ? repaymentTotals(draft) : null;
  const rateHint = draft?.kind === "loan" && draft.payment > 0 && draft.apr > 0
    ? draft.amount > 0 ? "Your monthly payment is used as typed. The rate checks it pays the loan off and works out what is still owed." : "Add the loan amount to use the interest rate."
    : null;

  return <View className="flex-1 bg-background">
    <FlatList
      ref={listRef}
      data={plans}
      keyExtractor={(item) => String(item.id)}
      keyboardShouldPersistTaps="handled"
      contentContainerClassName="w-full gap-4 px-page pt-4"
      contentContainerStyle={{ paddingBottom: navigationSpace }}
      ListHeaderComponent={<View className="gap-4">
        <View className="min-h-[48px] justify-center">
          <Text accessibilityRole="header" className="text-2xl font-semibold text-foreground">Payments</Text>
        </View>
        <View className="flex-row flex-wrap gap-2">
          <Button className="min-w-[116px] flex-1" disabled={saving} label="Add loan" icon={Plus} onPress={() => start("loan")} />
          <Button className="min-w-[116px] flex-1" disabled={saving} label="Add installments" icon={CreditCard} variant="secondary" onPress={() => start("card")} />
        </View>
        {plans.length === 0 && <View className="rounded-[24px] border border-border bg-surface px-4 py-6">
          <Text className="text-center text-sm text-muted-foreground">No loans or card payments yet.</Text>
        </View>}
      </View>}
      renderItem={({ item }) => {
        const info: RepaymentPlanCardInfo = { kind: item.kind, name: item.name, payment: repaymentForMonth(item, item.startMonth), monthsPaid: item.monthsPaid, stillOwed: repaymentTotals(item)?.stillOwed ?? null, term: item.term, startMonth: item.startMonth, endMonth: item.endMonth ?? (item.unbounded ? null : installmentEndMonth(item.startMonth, item.term)) };
        return <RepaymentPlanCard info={info} onEdit={() => edit(item)} onDelete={() => { if (!operationRef.current) setDeletingId(item.id); }} />;
      }}
    />
    {draft && <FormDialog title={editingId === null ? draft.kind === "loan" ? "Add loan" : "Add installments" : "Edit payment plan"} busy={saving} onClose={closeDraft}>
      <View pointerEvents={saving ? "none" : "auto"} accessibilityState={{ busy: saving }} className="gap-3">
          <View><Text className="mb-[7px] text-[13px] font-semibold text-foreground">Name</Text><TextInput value={draft.name} onChangeText={(name) => update({ name })} maxLength={100} placeholder="e.g. Car loan or phone payment" placeholderTextColor={colors.mutedForeground} className="min-h-[42px] rounded-lg border border-outline bg-card px-2.5 py-1 text-base focus:border-primary text-foreground" /></View>
          <Text className="text-sm text-muted-foreground">{draft.kind === "card" ? "Each installment is tracked separately and split evenly over the payment months." : "Enter a monthly payment, or an amount and interest rate to calculate one."}</Text>
          <View><Text className="mb-[7px] text-[13px] font-semibold text-foreground">{`${draft.kind === "card" ? "Total amount" : "Loan amount"} (${currencySymbol()})`}</Text><NumberInput value={draft.amount} onValidityChange={(valid) => setFieldValidity("amount", valid)} onChange={(amount) => update({ amount })} decimals={2} min={0} max={MAX_LOAN_AMOUNT} placeholder="0.00" /></View>
          {(draft.kind === "loan" || draft.unbounded) && <>
            <View><Text className="mb-[7px] text-[13px] font-semibold text-foreground">Monthly payment</Text><NumberInput value={draft.payment} onValidityChange={(valid) => setFieldValidity("payment", valid)} onChange={(payment) => update({ payment })} decimals={2} min={0} max={MAX_LOAN_AMOUNT} placeholder={draft.kind === "loan" && draft.payment === 0 && draftPayment > 0 ? `${formatCurrency(draftPayment)} (calculated)` : "0.00"} /></View>
            {draft.kind === "loan" && <View><Text className="mb-[7px] text-[13px] font-semibold text-foreground">Interest rate (% per year)</Text><NumberInput value={draft.apr} onValidityChange={(valid) => setFieldValidity("apr", valid)} onChange={(apr) => update({ apr })} decimals={3} min={0} max={MAX_LOAN_ANNUAL_RATE} placeholder="0" />{rateHint && <Text className="mt-1 text-xs text-muted-foreground">{rateHint}</Text>}</View>}
          </>}
          <View><Text className="mb-[7px] text-[13px] font-semibold text-foreground">{draft.unbounded ? "Payment limit (optional)" : "Number of monthly payments"}</Text><NumberInput value={draft.term} onValidityChange={(valid) => setFieldValidity("term", valid)} onChange={(term) => update(draft.unbounded ? { term, endMonth: term > 0 ? installmentEndMonth(draft.startMonth, term) : null } : { term, ...(draft.endMonth ? { endMonth: installmentEndMonth(draft.startMonth, term) } : {}) })} min={draft.unbounded ? 0 : 1} max={MAX_LOAN_TERM_MONTHS} placeholder="0" /></View>
          {editingId === null && <View><Text className="mb-[7px] text-[13px] font-semibold text-foreground">Payments already made</Text><NumberInput value={draft.monthsPaid} onValidityChange={(valid) => setFieldValidity("monthsPaid", valid)} onChange={(monthsPaid) => update({ monthsPaid, ...(startMonthTouched ? {} : { startMonth: addMonths(currentMonth(), -monthsPaid) }) })} min={0} max={MAX_LOAN_TERM_MONTHS} placeholder="0" /></View>}
          <View><Text className="mb-[7px] text-[13px] font-semibold text-foreground">First payment month</Text><Pressable onPress={() => setChoosingMonth(true)} accessible accessibilityRole="button" accessibilityLabel="First payment month" accessibilityValue={{ text: monthLabel(draft.startMonth) }} className="min-h-[42px] flex-row items-center gap-2 rounded-lg border border-outline bg-card px-2.5 active:opacity-70"><CalendarDays size={18} color={colors.mutedForeground} /><Text className="flex-1 text-base text-foreground">{monthLabel(draft.startMonth)}</Text><ChevronDown size={16} color={colors.mutedForeground} /></Pressable></View>
          {draftPayment > 0 && <View className="gap-1 rounded-lg bg-muted p-3">
            <Text className="text-sm font-semibold text-foreground">Monthly payment: {formatCurrency(draftPayment)}</Text>
            {draftTotals && <Text className="text-xs text-muted-foreground">{`Total ${formatCurrency(draftTotals.total)}`}{draftTotals.interest !== null ? ` · Interest ${formatCurrency(draftTotals.interest)}` : ""}</Text>}
            {draft.term > 0 ? <Text className="text-xs text-muted-foreground">{`${draft.monthsPaid} of ${draft.term} paid`} · {`${Math.max(0, draft.term - draft.monthsPaid)} payments remaining`}</Text> : <Text className="text-xs text-muted-foreground">{`${draft.monthsPaid} payments recorded`}</Text>}
            {draftTotals && draft.monthsPaid > 0 && <Text className="text-xs text-muted-foreground">{`Still owed: ${formatCurrency(draftTotals.stillOwed)}`}</Text>}
            <Text className="text-xs text-muted-foreground">Last payment month: {draft.endMonth ? monthLabel(draft.endMonth) : draft.unbounded ? "No end month" : draftEndMonth ? monthLabel(draftEndMonth) : "…"}</Text>
          </View>}
          {paymentProblem && <Text accessibilityRole="alert" className="text-sm font-semibold text-foreground">{paymentProblem}</Text>}
          {saveError && saveError !== paymentProblem && <Text accessibilityRole="alert" className="text-sm text-destructive">{saveError}</Text>}
          <View className="flex-row flex-wrap items-center gap-2">{editingId !== null && <Pressable onPress={() => setDeletingId(editingId)} disabled={saving} accessibilityRole="button" accessibilityLabel="Delete payment plan" className="mr-auto min-h-[48px] flex-row items-center gap-2 rounded-full px-1 active:opacity-70 disabled:opacity-50"><Trash2 size={16} color={colors.destructive} /><Text className="text-sm font-semibold text-destructive">Delete</Text></Pressable>}<Button className="min-w-[96px] flex-1" label="Cancel" disabled={saving} variant="text" onPress={closeDraft} /><Button className="min-w-[96px] flex-1" label="Save" disabled={invalidFields.size > 0 || paymentProblem !== null} busy={saving} onPress={() => { void save(); }} /></View>
      </View>
    </FormDialog>}
    <ConfirmDialog visible={discard} title="Discard changes?" message="Your changes to this payment plan have not been saved." confirmLabel="Discard changes" cancelLabel="Keep editing" onClose={() => setDiscard(false)} onConfirm={dismissDraft} />
    {draft && choosingMonth && <DatePicker mode="month" initialDisplay="current" value={draft.startMonth} onChange={(startMonth) => { if (startMonth) { update({ startMonth, ...((draft.unbounded || draft.endMonth) && draft.term > 0 ? { endMonth: installmentEndMonth(startMonth, draft.term) } : {}) }); setStartMonthTouched(true); } }} onClose={() => setChoosingMonth(false)} />}
    <ConfirmDialog visible={deletingId !== null} title="Delete payment plan?" message="This removes the plan and its recorded monthly payments." destructive confirmLabel="Delete" onClose={() => setDeletingId(null)} onConfirm={remove} />
  </View>;
}
