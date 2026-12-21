import {
  ArrowUpRight,
  CalendarRange,
  CheckCircle2,
  Clock,
  Repeat,
  TrendingUp,
  Users,
} from "lucide-react";

import { type Period, PERIOD_DATA } from "./bento-data";

export function TripSplitCard({
  isSettled,
  setIsSettled,
}: {
  isSettled: boolean;
  setIsSettled: (v: boolean) => void;
}) {
  return (
    <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-[28px] border border-border/70 bg-card p-6 shadow-sm transition-all duration-300 hover:border-primary/40 hover:shadow-xl dark:border-border/50">
      <div>
        <div className="flex items-center justify-between">
          <span className="grid size-9 place-items-center rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
            <Users className="size-4" />
          </span>
          <span className="rounded-full bg-purple-500/15 px-2.5 py-0.5 text-[10px] font-bold text-purple-600 dark:text-purple-400">
            Zero IOU Tension
          </span>
        </div>

        <h3 className="mt-4 text-lg font-black tracking-tight text-foreground">
          Event & Trip Bill Splitting
        </h3>

        <div className="mt-2 flex gap-1.5 text-[11px] font-semibold text-muted-foreground">
          <span className="rounded-md bg-muted/80 px-2 py-0.5">
            👥 4 Friends
          </span>
          <span className="rounded-md bg-muted/80 px-2 py-0.5">
            🌴 Goa Vacation
          </span>
        </div>

        {/* Settlement Interactive Box */}
        <div className="mt-4 rounded-2xl border border-border/80 bg-muted/30 p-3.5">
          <div className="flex items-center justify-between text-xs font-extrabold text-foreground">
            <span>Beach Villa Airbnb</span>
            <span className={isSettled ? "text-emerald-500" : "text-primary"}>
              {isSettled ? "✓ ₹0 Settled" : "+₹3,500 Owed"}
            </span>
          </div>

          <div className="mt-2.5 flex items-center justify-between">
            <div className="flex -space-x-1.5 overflow-hidden">
              {["R", "P", "T", "You"].map((initial, i) => (
                <div
                  key={i}
                  className="grid size-6 place-items-center rounded-full border border-card bg-primary/20 text-[10px] font-bold text-primary"
                >
                  {initial}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setIsSettled(!isSettled)}
              className={`rounded-xl px-2.5 py-1 text-[11px] font-bold transition-all cursor-pointer ${
                isSettled
                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                  : "bg-primary text-primary-foreground shadow-xs hover:bg-primary/90 active:scale-95"
              }`}
            >
              {isSettled ? "Settled" : "Tap to Settle"}
            </button>
          </div>
        </div>
      </div>

      <div className="mt-5 border-t border-border/70 pt-3 text-[11px] font-bold text-primary flex items-center justify-between">
        <span>Automatic Net Debt Math</span>
        <CheckCircle2 className="size-3.5" />
      </div>
    </div>
  );
}

export function AutopilotCard({
  isAutopilotOn,
  setIsAutopilotOn,
}: {
  isAutopilotOn: boolean;
  setIsAutopilotOn: (v: boolean) => void;
}) {
  return (
    <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-[28px] border border-border/70 bg-card p-6 shadow-sm transition-all duration-300 hover:border-primary/40 hover:shadow-xl dark:border-border/50">
      <div>
        <div className="flex items-center justify-between">
          <span className="grid size-9 place-items-center rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
            <Repeat className="size-4" />
          </span>
          <span className="rounded-full bg-teal-500/15 px-2.5 py-0.5 text-[10px] font-bold text-teal-600 dark:text-teal-400">
            Background Crons
          </span>
        </div>

        <h3 className="mt-4 text-lg font-black tracking-tight text-foreground">
          Recurring Autopilot Rules
        </h3>

        <div className="mt-2 flex gap-1.5 text-[11px] font-semibold text-muted-foreground">
          <span className="rounded-md bg-muted/80 px-2 py-0.5">Rent</span>
          <span className="rounded-md bg-muted/80 px-2 py-0.5">SIPs</span>
          <span className="rounded-md bg-muted/80 px-2 py-0.5">WiFi</span>
          <span className="rounded-md bg-muted/80 px-2 py-0.5">Salary</span>
        </div>

        {/* Live Rule with iOS-Style Toggle Switch */}
        <div className="mt-4 rounded-2xl border border-border/80 bg-muted/30 p-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className={`size-2 rounded-full ${isAutopilotOn ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground"}`}
              />
              <span className="text-xs font-bold text-foreground">
                House Rent Auto-Post
              </span>
            </div>
            <span className="text-xs font-black text-rose-500">−₹18,000</span>
          </div>

          <div className="mt-2.5 flex items-center justify-between pt-2 border-t border-border/50 text-[11px]">
            <span className="text-muted-foreground">
              {isAutopilotOn ? "Triggers 1st of month" : "Rule Paused"}
            </span>
            <button
              type="button"
              onClick={() => setIsAutopilotOn(!isAutopilotOn)}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                isAutopilotOn ? "bg-primary" : "bg-muted-foreground/30"
              }`}
            >
              <span
                className={`pointer-events-none inline-block size-4 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                  isAutopilotOn ? "translate-x-4" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      <div className="mt-5 border-t border-border/70 pt-3 text-[11px] font-bold text-primary flex items-center justify-between">
        <span>Zero Manual Entry Required</span>
        <Clock className="size-3.5" />
      </div>
    </div>
  );
}

export function DeltaCard({
  activePeriod,
  setActivePeriod,
}: {
  activePeriod: Period;
  setActivePeriod: (p: Period) => void;
}) {
  const current = PERIOD_DATA[activePeriod];

  return (
    <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-[28px] border border-border/70 bg-card p-6 shadow-sm transition-all duration-300 hover:border-primary/40 hover:shadow-xl dark:border-border/50">
      <div>
        <div className="flex items-center justify-between">
          <span className="grid size-9 place-items-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
            <CalendarRange className="size-4" />
          </span>
          <span className="rounded-full bg-blue-500/15 px-2.5 py-0.5 text-[10px] font-bold text-blue-600 dark:text-blue-400">
            Delta Velocity
          </span>
        </div>

        <h3 className="mt-4 text-lg font-black tracking-tight text-foreground">
          Multi-Period Delta Intelligence
        </h3>

        {/* Segmented Native Period Control */}
        <div className="mt-3 flex rounded-xl border border-border/80 bg-muted/60 p-1">
          {(["Day", "Week", "Month", "Year"] as Period[]).map((period) => (
            <button
              key={period}
              type="button"
              onClick={() => setActivePeriod(period)}
              className={`flex-1 rounded-lg py-1 text-xs font-bold transition-all cursor-pointer ${
                activePeriod === period
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {period}
            </button>
          ))}
        </div>

        {/* Micro Velocity Visual Bar */}
        <div className="mt-4 rounded-2xl border border-border/80 bg-muted/30 p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground font-medium">
              {current.desc}
            </span>
            <span className="font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5">
              <TrendingUp className="size-3.5" /> {current.delta}
            </span>
          </div>

          {/* Spark bars */}
          <div className="mt-3 flex items-end gap-1.5 h-7">
            {current.bars.map((bar, i) => (
              <div
                key={i}
                className="flex-1 rounded-t-sm bg-primary/25 transition-all duration-300 hover:bg-primary"
                style={{ height: `${bar}%` }}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="mt-5 border-t border-border/70 pt-3 text-[11px] font-bold text-primary flex items-center justify-between">
        <span>Real-Time Net Worth Velocity</span>
        <ArrowUpRight className="size-3.5" />
      </div>
    </div>
  );
}
