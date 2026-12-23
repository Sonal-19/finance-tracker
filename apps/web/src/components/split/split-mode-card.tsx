import { Check, Handshake, Zap } from "lucide-react";

import { SectionCard } from "@/components/app/section-card";
import { useAuth } from "@/hooks/use-auth";
import { type SplitMode, useSetSplitMode } from "@/hooks/use-split-answers";
import { cn } from "@/lib/utils";

const MODES: {
  value: SplitMode;
  icon: typeof Zap;
  title: string;
  text: string;
}[] = [
  {
    value: "trusted",
    icon: Zap,
    title: "Trusted: add automatically",
    text: "Counts in your totals and expenses at once. Dispute it if it's wrong.",
  },
  {
    value: "agree",
    icon: Handshake,
    title: "Agree first",
    text: "Counts in nothing until you agree. You can dispute it instead.",
  },
];

/** How new bills this person adds with the user on them are handled. */
export function SplitModeCard({
  personId,
  first,
  mode,
}: {
  personId: number;
  first: string;
  mode: SplitMode | null;
}) {
  const save = useSetSplitMode(personId);
  const { user } = useAuth();
  const shown = save.isPending ? save.variables : mode;
  return (
    <SectionCard title={`When ${first} adds a bill`}>
      <div
        role="radiogroup"
        aria-label={`When ${first} adds a bill`}
        className="grid gap-2 sm:grid-cols-2"
      >
        {MODES.map((m) => {
          const on = shown === m.value;
          return (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={save.isPending}
              onClick={() => mode !== m.value && save.mutate(m.value)}
              className={cn(
                "flex items-start gap-3 rounded-2xl border p-3 text-left transition-colors",
                on
                  ? "border-primary bg-accent text-accent-foreground"
                  : "hover:bg-muted",
              )}
            >
              <m.icon className="mt-0.5 size-4 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{m.title}</span>
                <span className={cn("text-xs", !on && "text-muted-foreground")}>
                  {m.text}
                </span>
              </span>
              {on && <Check className="size-4 shrink-0" />}
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        {shown
          ? "Applies to bills they add from now on."
          : `Not chosen yet: their bills count in your balance at once and ${
              user?.taggedExpenses === "auto"
                ? "are added to your expenses"
                : "stay out of your expenses until you add them"
            }.`}
      </p>
    </SectionCard>
  );
}
