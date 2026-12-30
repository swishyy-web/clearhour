import { Ban, Check, TriangleAlert } from "lucide-react";
import type { Verdict } from "@/lib/science";

export const VERDICT = {
  go: { label: "Go", Icon: Check, bar: "bg-go", chip: "bg-go-tint", icon: "text-go" },
  care: { label: "Take care", Icon: TriangleAlert, bar: "bg-care", chip: "bg-care-tint", icon: "text-[#8a5d00]" },
  avoid: { label: "Avoid", Icon: Ban, bar: "bg-avoid bar-avoid", chip: "bg-avoid-tint", icon: "text-avoid" },
} as const;

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const { label, Icon, chip, icon } = VERDICT[verdict];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-sm font-semibold ${chip}`}>
      <Icon className={`size-4 ${icon}`} aria-hidden />
      {label}
    </span>
  );
}
