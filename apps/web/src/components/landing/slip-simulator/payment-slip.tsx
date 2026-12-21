import { Receipt, ShieldCheck, Zap } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useState } from "react";

import {
  BudgetControls,
  GoalControls,
  SplitControls,
  UpiControls,
} from "./slip-controls";
import {
  type Settled,
  SLIP_TABS,
  type SlipType,
  UPI_OPTIONS,
} from "./slip-data";
import { BudgetSlip, GoalSlip, SplitSlip, UpiSlip } from "./slip-faces";

/** The landing page's tactile payment slip: four demo slips with live
 * controls beside them. */
export function PaymentSlipSimulator() {
  const [activeSlip, setActiveSlip] = useState<SlipType>("upi");
  const [selectedUpi, setSelectedUpi] = useState<string>("gpay");
  const upiData =
    UPI_OPTIONS.find((u) => u.id === selectedUpi) ?? UPI_OPTIONS[0]!;
  const [simSpend, setSimSpend] = useState<number>(6800);
  const [settled, setSettled] = useState<Settled>({
    rahul: true,
    priya: false,
    amit: false,
  });
  const toggleSettle = (id: string) =>
    setSettled((prev) => ({ ...prev, [id]: !prev[id] }));
  const [extraDeposit, setExtraDeposit] = useState<number>(15000);

  return (
    <div className="w-full">
      {/* -------------------------------------------------------------------- */}
      {/*        SWIPEABLE NATIVE SEGMENTED TABS (MOBILE + DESKTOP)            */}
      {/* -------------------------------------------------------------------- */}
      <div className="no-scrollbar flex items-center justify-start sm:justify-center gap-2 overflow-x-auto pb-4 pt-2 -mx-4 px-4 sm:mx-0 sm:px-0">
        {SLIP_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSlip === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSlip(tab.id)}
              className={`group relative flex shrink-0 items-center gap-2 rounded-2xl sm:rounded-full px-3.5 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-bold transition-all duration-200 cursor-pointer ${
                isActive
                  ? "bg-primary text-primary-foreground shadow-lg shadow-primary/25 scale-[1.02]"
                  : "bg-card/90 border border-border/80 text-muted-foreground hover:bg-muted/80 hover:text-foreground active:scale-95 dark:bg-[#121a21] dark:border-white/10"
              }`}
            >
              <Icon className="size-4 shrink-0" />
              <span>{tab.label}</span>
              <span
                className={`hidden md:inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                  isActive
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-muted text-muted-foreground group-hover:text-foreground dark:bg-white/10"
                }`}
              >
                {tab.badge}
              </span>
            </button>
          );
        })}
      </div>

      {/* -------------------------------------------------------------------- */}
      {/*           MAIN TWO-COLUMN STAGE: SLIP CARD + COMPANION PANEL         */}
      {/* -------------------------------------------------------------------- */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 items-start">
        {/* =================================================================== */}
        {/*             LEFT COLUMN: THE TACTILE PAYMENT SLIP NOTE              */}
        {/* =================================================================== */}
        <div className="lg:col-span-7 flex justify-center">
          <div className="relative w-full max-w-lg rounded-3xl border border-border/90 bg-white p-5 sm:p-7 shadow-2xl backdrop-blur-xl transition-all dark:border-white/15 dark:bg-[#16212b] dark:shadow-[0_25px_60px_-15px_rgba(0,0,0,0.8)] ring-1 ring-black/5 dark:ring-white/10">
            {/* Top Jagged Receipt Sawtooth Edge */}
            <div className="absolute -top-2 left-6 right-6 h-2 overflow-hidden pointer-events-none">
              <svg
                className="w-full h-2 fill-white dark:fill-[#16212b]"
                preserveAspectRatio="none"
                viewBox="0 0 240 8"
              >
                <polygon points="0,8 3,0 6,8 9,0 12,8 15,0 18,8 21,0 24,8 27,0 30,8 33,0 36,8 39,0 42,8 45,0 48,8 51,0 54,8 57,0 60,8 63,0 66,8 69,0 72,8 75,0 78,8 81,0 84,8 87,0 90,8 93,0 96,8 99,0 102,8 105,0 108,8 111,0 114,8 117,0 120,8 123,0 126,8 129,0 132,8 135,0 138,8 141,0 144,8 147,0 150,8 153,0 156,8 159,0 162,8 165,0 168,8 171,0 174,8 177,0 180,8 183,0 186,8 189,0 192,8 195,0 198,8 201,0 204,8 207,0 210,8 213,0 216,8 219,0 222,8 225,0 228,8 231,0 234,8 237,0 240,8" />
              </svg>
            </div>

            {/* Slip Header */}
            <div className="flex items-center justify-between border-b border-border/70 dark:border-white/10 pb-3 text-xs">
              <div className="flex items-center gap-2">
                <div className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
                  <Receipt className="size-3.5" />
                </div>
                <div>
                  <p className="font-mono text-[9px] tracking-wider text-muted-foreground uppercase">
                    TACTILE VOUCHER
                  </p>
                  <p className="font-mono text-xs font-bold text-foreground">
                    {activeSlip === "upi" && upiData.ref}
                    {activeSlip === "budget" && "FT-BUDGET-OCT26"}
                    {activeSlip === "split" && "FT-SPLIT-GOA-2026"}
                    {activeSlip === "goal" && "FT-GOAL-RESERVE-01"}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="font-mono text-[10px] font-semibold text-muted-foreground">
                  Today, 2:45 PM
                </p>
                <p className="font-mono text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                  VERIFIED ✓
                </p>
              </div>
            </div>

            {/* Slip Content Morphing via AnimatePresence */}
            <AnimatePresence mode="wait">
              {activeSlip === "upi" && (
                <UpiSlip key="slip-upi" upiData={upiData} />
              )}
              {activeSlip === "budget" && (
                <BudgetSlip key="slip-budget" simSpend={simSpend} />
              )}
              {activeSlip === "split" && (
                <SplitSlip key="slip-split" settled={settled} />
              )}
              {activeSlip === "goal" && (
                <GoalSlip key="slip-goal" extraDeposit={extraDeposit} />
              )}
            </AnimatePresence>

            {/* ---------------------------------------------------------------- */}
            {/*          THE ICONIC PERFORATION LINE WITH TICKET CUTOUTS         */}
            {/* ---------------------------------------------------------------- */}
            <div className="relative my-6 -mx-5 sm:-mx-7 flex items-center">
              {/* Left Circular Punch Notch */}
              <div className="size-6 -ml-3 rounded-full bg-background border-r border-t border-b border-border/80 dark:border-white/10 shadow-[inset_-2px_0_4px_rgba(0,0,0,0.15)]" />
              {/* Dashed Tear Line */}
              <div className="w-full border-t-2 border-dashed border-border/80 dark:border-white/15 mx-1" />
              {/* Right Circular Punch Notch */}
              <div className="size-6 -mr-3 rounded-full bg-background border-l border-t border-b border-border/80 dark:border-white/10 shadow-[inset_2px_0_4px_rgba(0,0,0,0.15)]" />
            </div>

            {/* Slip Tear-Off Stub: Barcode & Bank-Grade Security Guarantee */}
            <div className="flex flex-col items-center justify-center pt-1 text-center">
              {/* Stylized Modern Barcode SVG */}
              <div className="flex h-8 items-end gap-1 px-4 opacity-80 dark:opacity-70">
                {[
                  2, 1, 3, 1, 4, 2, 1, 3, 2, 4, 1, 2, 3, 1, 2, 4, 2, 1, 3, 2, 1,
                  4, 2, 1, 3, 1, 2,
                ].map((w, i) => (
                  <div
                    key={i}
                    className="h-full bg-foreground rounded-xs"
                    style={{ width: `${w * 1.5}px` }}
                  />
                ))}
              </div>
              <p className="mt-1.5 font-mono text-[10px] tracking-[0.25em] text-muted-foreground uppercase">
                FT-INR · 8901 2345 6789 · TACTILE SLIP
              </p>
              <div className="mt-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="size-3.5" />
                <span>Bank-Grade Privacy · Zero Bank SMS Reading</span>
              </div>
            </div>

            {/* Bottom Jagged Receipt Sawtooth Edge */}
            <div className="absolute -bottom-2 left-6 right-6 h-2 overflow-hidden pointer-events-none">
              <svg
                className="w-full h-2 fill-white dark:fill-[#16212b] rotate-180"
                preserveAspectRatio="none"
                viewBox="0 0 240 8"
              >
                <polygon points="0,8 3,0 6,8 9,0 12,8 15,0 18,8 21,0 24,8 27,0 30,8 33,0 36,8 39,0 42,8 45,0 48,8 51,0 54,8 57,0 60,8 63,0 66,8 69,0 72,8 75,0 78,8 81,0 84,8 87,0 90,8 93,0 96,8 99,0 102,8 105,0 108,8 111,0 114,8 117,0 120,8 123,0 126,8 129,0 132,8 135,0 138,8 141,0 144,8 147,0 150,8 153,0 156,8 159,0 162,8 165,0 168,8 171,0 174,8 177,0 180,8 183,0 186,8 189,0 192,8 195,0 198,8 201,0 204,8 207,0 210,8 213,0 216,8 219,0 222,8 225,0 228,8 231,0 234,8 237,0 240,8" />
              </svg>
            </div>
          </div>
        </div>

        {/* =================================================================== */}
        {/*          RIGHT COLUMN: INTERACTIVE CONTROLS & HIGHLIGHT CARDS       */}
        {/* =================================================================== */}
        <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
          {/* Card: Active Controls */}
          <div className="rounded-3xl border border-border/80 bg-card/90 p-5 sm:p-6 shadow-xl backdrop-blur-md dark:border-white/10 dark:bg-[#141d26]">
            {activeSlip === "upi" && (
              <UpiControls
                upiData={upiData}
                selectedUpi={selectedUpi}
                onSelect={setSelectedUpi}
              />
            )}
            {activeSlip === "budget" && (
              <BudgetControls simSpend={simSpend} setSimSpend={setSimSpend} />
            )}
            {activeSlip === "split" && (
              <SplitControls settled={settled} toggleSettle={toggleSettle} />
            )}
            {activeSlip === "goal" && (
              <GoalControls
                extraDeposit={extraDeposit}
                setExtraDeposit={setExtraDeposit}
              />
            )}
          </div>

          {/* Quick Highlight Proof Badges */}
          <div className="grid grid-cols-1 gap-3 text-xs">
            <div className="flex items-center gap-2.5 rounded-2xl border border-border/70 bg-card/60 dark:bg-[#141d26] dark:border-white/10 p-3.5 shadow-xs">
              <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <ShieldCheck className="size-4" />
              </span>
              <div>
                <p className="font-bold text-foreground">Zero SMS Scraping</p>
                <p className="text-[11px] text-muted-foreground">
                  100% private ledger
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-2xl border border-border/70 bg-card/60 dark:bg-[#141d26] dark:border-white/10 p-3.5 shadow-xs">
              <span className="flex size-7 items-center justify-center rounded-lg bg-income/10 text-income">
                <Zap className="size-4" />
              </span>
              <div>
                <p className="font-bold text-foreground">₹ Lakhs Native</p>
                <p className="text-[11px] text-muted-foreground">
                  Indian financial format
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
