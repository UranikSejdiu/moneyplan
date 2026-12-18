import { Text } from "./ui/Typography";
import { Pressable, View } from "react-native";
import { ChevronRight, CreditCard, Landmark, Trash2 } from "./AppIcons";
import { monthLabel } from "../lib/monthLabel";
import { useThemeColors } from "../lib/theme";
import { formatCurrency } from "../lib/utils";
import type { RepaymentKind } from "../lib/repaymentPlans";
import { IconButton } from "./ui/Button";

export interface RepaymentPlanCardInfo {
  kind: RepaymentKind;
  name: string;
  payment: number;
  monthsPaid: number;
  stillOwed?: number | null;
  term: number;
  startMonth: string | null;
  endMonth: string | null;
}

interface Props {
  info: RepaymentPlanCardInfo;
  onEdit?: () => void;
  onDelete?: () => void;
}

export function RepaymentPlanCard({ info, onEdit, onDelete }: Props) {
  const colors = useThemeColors();
  const Icon = info.kind === "loan" ? Landmark : CreditCard;
  const progress = info.term > 0 ? Math.min(100, Math.round((info.monthsPaid / info.term) * 100)) : 0;
  // The whole card opens the editor, which also holds Delete; › marks it as tappable.
  return <Pressable disabled={!onEdit} onPress={onEdit} accessibilityRole={onEdit ? "button" : undefined} accessibilityLabel={onEdit ? `Edit ${info.name}` : undefined}
    className="gap-3 rounded-[24px] border border-border bg-surface p-4 active:opacity-70">
    <View className="flex-row items-center gap-3">
      <View className="h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted"><Icon size={18} color={colors.foreground} /></View>
      <View className="min-w-0 flex-1 gap-0.5">
        <Text className="text-base font-semibold text-foreground" numberOfLines={2}>{info.name}</Text>
        <Text className="text-label-medium text-muted-foreground">{info.kind === "loan" ? "Loan" : "Installments"}</Text>
      </View>
      {onEdit ? <ChevronRight size={18} color={colors.mutedForeground} /> : onDelete ? <IconButton icon={Trash2} onPress={onDelete} accessibilityLabel="Delete" /> : null}
    </View>
    <View className="flex-row flex-wrap items-baseline gap-x-2 border-t border-border pt-3">
      <Text className="shrink text-xl font-semibold text-foreground" style={{ fontVariant: ["tabular-nums"] }}>{formatCurrency(info.payment)}</Text>
      <Text className="text-label-medium text-muted-foreground">/ month</Text>
    </View>
    <View className="gap-1.5">
      <Text className="text-label-medium text-muted-foreground">{info.term > 0 ? `${info.monthsPaid} of ${info.term} paid` : `${info.monthsPaid} payments recorded`}{info.stillOwed != null && info.monthsPaid > 0 && info.monthsPaid < info.term ? ` · ${formatCurrency(info.stillOwed)} still owed` : ""}</Text>
      {info.term > 0 && <View accessible accessibilityRole="progressbar" accessibilityLabel="Payments made"
        accessibilityValue={{ min: 0, max: info.term, now: Math.min(info.monthsPaid, info.term) }}
        className="h-1.5 overflow-hidden rounded-full bg-secondary-container">
        <View className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
      </View>}
      {(info.startMonth || info.endMonth) && <Text className="text-label-medium text-muted-foreground">First month: {info.startMonth ? monthLabel(info.startMonth) : "…"} · {info.endMonth ? `Last: ${monthLabel(info.endMonth)}` : "No end month"}</Text>}
    </View>
  </Pressable>;
}
