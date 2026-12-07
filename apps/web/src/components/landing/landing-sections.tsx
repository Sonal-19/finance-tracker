import { CheckCircle2, Layers, Receipt, ShieldCheck } from "lucide-react";
import { motion } from "motion/react";
import type { Ref } from "react";
import { FeatureBento } from "@/components/landing/feature-bento";
import { PaymentSlipSimulator } from "./slip-simulator/payment-slip";
import { WealthCalculator } from "./wealth-calculator";

// The landing page's middle sections, top to bottom.

export function SimulatorSection({ ref }: { ref: Ref<HTMLElement> }) {
  return (
    <section
      ref={ref}
      id="live-demo"
      className="scroll-mt-20 relative overflow-hidden bg-gradient-to-b from-card/30 via-background to-card/20 py-16 sm:py-24"
    >
      <div className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 size-96 rounded-full bg-primary/10 blur-3xl" />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="mx-auto max-w-4xl text-center"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1 text-xs font-bold text-primary">
            <Receipt className="size-3.5 text-primary" /> Tactile Payment Slips
          </span>
          <h2 className="mt-3 text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-foreground leading-snug">
            Every Rupee in <br className="sm:hidden" />
            <span className="text-gradient-primary">Tactile Payment Slips</span>
            .
          </h2>
          <p className="mt-3 text-muted-foreground text-sm sm:text-base md:text-lg max-w-3xl mx-auto leading-relaxed">
            No bloated spreadsheets or overwhelming tables. Test payment tags,
            proactive budget cautions, and trip settlements in realistic,
            tactile voucher slips.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.15 }}
          className="mt-10"
        >
          <PaymentSlipSimulator />
        </motion.div>
      </div>
    </section>
  );
}

export function FeaturesSection({ ref }: { ref: Ref<HTMLElement> }) {
  return (
    <section
      ref={ref}
      id="features"
      className="relative overflow-hidden border-t border-border/70 bg-card/40 py-16 sm:py-24"
    >
      <div className="pointer-events-none absolute -top-24 right-1/4 -z-10 size-80 rounded-full bg-primary/10 blur-3xl" />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="mx-auto max-w-3xl text-center mb-12"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1 text-xs font-bold text-primary">
            <Layers className="size-3.5" /> Interactive Feature Suite
          </span>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            Engineered for the nuances of Indian personal finance.
          </h2>
          <p className="mt-3 text-muted-foreground sm:text-lg">
            Tap payment tags, test alert thresholds, and switch tracking periods
            in real time.
          </p>
        </motion.div>

        <FeatureBento />
      </div>
    </section>
  );
}

export function CalculatorSection({
  onStartFree,
}: {
  onStartFree: () => void;
}) {
  return (
    <section
      id="calculator-section"
      className="relative overflow-hidden border-t border-border/70 bg-background py-16 sm:py-24"
    >
      <div className="pointer-events-none absolute -bottom-20 -left-20 size-80 rounded-full bg-primary/10 blur-3xl" />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, scale: 0.98, y: 20 }}
          whileInView={{ opacity: 1, scale: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4 }}
        >
          <WealthCalculator onStartFree={onStartFree} />
        </motion.div>
      </div>
    </section>
  );
}

export function ComparisonSection() {
  return (
    <section
      id="indian-finance"
      className="relative overflow-hidden border-t border-border/70 bg-card/30 py-16 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="mx-auto max-w-3xl text-center"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1 text-xs font-bold text-primary">
            <ShieldCheck className="size-3.5 text-primary" /> Privacy & Local
            Standards
          </span>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            Why SpentOwl is different.
          </h2>
          <p className="mt-3 text-muted-foreground sm:text-lg">
            Commercial budgeting apps scrape your private SMS inbox, push
            unwanted personal loans, and sell your data. SpentOwl is clean,
            private, and 100% free.
          </p>
        </motion.div>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {/* Bad Option 1 */}
          <div className="rounded-3xl border border-destructive/25 bg-destructive/5 p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <span className="rounded-full bg-destructive/15 px-3 py-1 text-xs font-bold text-destructive">
                ❌ Commercial Fintech Apps
              </span>
              <h3 className="mt-4 text-lg font-bold text-foreground">
                SMS Scrapers & Loan Pushes
              </h3>
              <p className="mt-2 text-xs sm:text-sm text-muted-foreground leading-relaxed">
                Requires invasive read access to your entire SMS inbox.
                Constantly pushes high-interest personal loans and credit cards.
                Slow and ad-ridden.
              </p>
            </div>
            <p className="mt-6 text-xs font-semibold text-destructive">
              Violates your bank-grade privacy
            </p>
          </div>

          {/* Bad Option 2 */}
          <div className="rounded-3xl border border-warning/25 bg-warning/5 p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <span className="rounded-full bg-warning/15 px-3 py-1 text-xs font-bold text-warning">
                ❌ Manual Excel Spreadsheets
              </span>
              <h3 className="mt-4 text-lg font-bold text-foreground">
                Cumbersome & Clunky on Mobile
              </h3>
              <p className="mt-2 text-xs sm:text-sm text-muted-foreground leading-relaxed">
                Extremely painful to update on an iPhone or Android screen. Zero
                proactive budget warning alerts, manual formula breakage, and no
                automatic recurring rules.
              </p>
            </div>
            <p className="mt-6 text-xs font-semibold text-warning">
              High friction causes tracking abandonment
            </p>
          </div>

          {/* The Solution */}
          <div className="rounded-3xl border-2 border-[#22c55e]/50 bg-emerald-500/5 p-6 sm:p-8 flex flex-col justify-between shadow-xl shadow-emerald-500/10">
            <div>
              <span className="rounded-full bg-[#22c55e] text-[#052e16] px-3 py-1 text-xs font-extrabold shadow-sm">
                ✓ SpentOwl
              </span>
              <h3 className="mt-4 text-lg font-bold text-foreground">
                Tactile, Native & 100% Private
              </h3>
              <p className="mt-2 text-xs sm:text-sm text-muted-foreground leading-relaxed">
                Installable PWA on iOS/Android, native Indian ₹ Lakhs
                formatting, 80%/100% budget alerts, event bill splitting, and
                zero SMS scraping.
              </p>
            </div>
            <div className="mt-6 flex items-center justify-between text-xs font-bold text-[#16a34a] dark:text-[#4ade80]">
              <span>100% Free · No Paywalls</span>
              <CheckCircle2 className="size-4" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
