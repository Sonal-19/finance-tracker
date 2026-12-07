import { ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

const FAQS = [
  {
    q: "Is SpentOwl completely free to use?",
    a: "Yes! SpentOwl is completely free. There are no hidden fees, paywalls, or premium tiers. All features—including unlimited transactions, budgets, recurring rules, reports, and CSV export—are unlocked for everyone.",
  },
  {
    q: "Do you ask for my bank netbanking password or read my SMS?",
    a: "Never! Unlike commercial fintech apps that scrape your private SMS inbox or request bank login credentials, SpentOwl respects your privacy completely. You log transactions cleanly without linking sensitive bank credentials.",
  },
  {
    q: "How does the email OTP verification work?",
    a: "When you sign up or reset your password, a secure 6-digit code is dispatched to your email. In local development mode, you can simply use the pre-configured code 123456 for instant testing.",
  },
  {
    q: "Can I install SpentOwl on my phone?",
    a: "Yes! The SpentOwl Android app is on Google Play, and the iPhone app is coming to the App Store soon. You can also install the website itself: tap 'Add to Home Screen' in Safari on iOS or Chrome on Android.",
  },
  {
    q: "How does split expense tracking work?",
    a: "You can create an Event (e.g. 'Manali Trip') and record group expenses. SpentOwl automatically calculates your exact share, tracks who paid, and shows who owes whom without touching your personal bank accounts until settled.",
  },
  {
    q: "Can I export my financial data for tax season?",
    a: "Yes! With one tap, you can download a complete CSV of all or filtered transactions. It formats cleanly for Excel, Google Sheets, or your CA during ITR filing season.",
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: "1",
    title: "Sign up, It's Free!",
    desc: "Create your account in under 30 seconds with instant email OTP. Zero bank passwords, zero SMS scraping, and no credit card required.",
  },
  {
    step: "2",
    title: "Log Cash, Cards & Banks",
    desc: "Add your cash wallet, bank accounts, and monthly category limits with real-time 80% & 100% threshold alerts.",
  },
  {
    step: "3",
    title: "Gain 100% Financial Clarity",
    desc: "Split trip & flat bills with friends, watch savings milestones compound, and export tax-ready CSV reports anytime.",
  },
];

/** "How it works" steps beside the FAQ accordion. */
export function FaqSection() {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  return (
    <section
      id="faq-section"
      className="border-t border-border/70 bg-gradient-to-b from-card/30 via-background to-card/20 py-14 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 sm:gap-12 lg:gap-10 xl:gap-16 items-start">
          {/* ---------------------------------------------------------------- */}
          {/*                 LEFT COLUMN: THE PROCESS / HOW IT WORKS          */}
          {/* ---------------------------------------------------------------- */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="lg:col-span-5"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3.5 py-1 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-primary">
              The Process
            </span>
            <h2 className="mt-3 text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-foreground">
              How it Works
            </h2>
            <p className="mt-2 text-xs sm:text-sm md:text-base text-muted-foreground leading-relaxed max-w-md">
              Start tracking in three simple, frictionless steps. No netbanking
              passwords, zero bank SMS reading.
            </p>

            {/* Vertical Step Timeline */}
            <div className="relative mt-8 sm:mt-10 space-y-6 sm:space-y-8">
              {/* Continuous Connecting Line */}
              <div className="pointer-events-none absolute left-4 sm:left-5 top-4 bottom-5 w-0.5 bg-gradient-to-b from-primary/40 via-primary/20 to-border/50" />

              {HOW_IT_WORKS_STEPS.map((item, idx) => (
                <div
                  key={idx}
                  className="relative flex items-start gap-4 sm:gap-5"
                >
                  {/* Step number badge */}
                  <div className="relative z-10 flex size-8 sm:size-10 shrink-0 items-center justify-center rounded-xl border border-border/90 bg-card font-black text-xs sm:text-sm text-foreground shadow-sm shadow-black/5 dark:border-border/60">
                    {item.step}
                  </div>

                  {/* Step text content */}
                  <div className="pt-0.5 sm:pt-1">
                    <h3 className="text-sm sm:text-base lg:text-lg font-bold text-foreground">
                      {item.title}
                    </h3>
                    <p className="mt-1 sm:mt-1.5 text-xs sm:text-sm text-muted-foreground leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* ---------------------------------------------------------------- */}
          {/*               RIGHT COLUMN: FREQUENTLY ASKED QUESTIONS           */}
          {/* ---------------------------------------------------------------- */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="lg:col-span-7"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3.5 py-1 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-primary">
              General FAQs
            </span>
            <h2 className="mt-3 text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-foreground">
              Frequently Asked Questions
            </h2>
            <p className="mt-2 text-xs sm:text-sm md:text-base text-muted-foreground leading-relaxed">
              Quick answers to common questions about privacy, features, and
              security.
            </p>

            {/* Accordion List */}
            <div className="mt-8 sm:mt-10 space-y-3 sm:space-y-3.5">
              {FAQS.map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={idx}
                    className={`rounded-2xl border transition-all duration-200 ${
                      isOpen
                        ? "border-[#22c55e]/40 bg-card shadow-md shadow-[#22c55e]/5 dark:border-[#22c55e]/30"
                        : "border-border/80 bg-card/90 hover:border-border hover:bg-card shadow-xs dark:border-border/60"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-3 p-4 sm:p-5 text-left cursor-pointer transition-colors"
                      aria-expanded={isOpen}
                    >
                      <span
                        className={`text-xs sm:text-sm md:text-base font-bold transition-colors ${
                          isOpen
                            ? "text-[#16a34a] dark:text-[#4ade80]"
                            : "text-foreground hover:text-foreground/80"
                        }`}
                      >
                        {faq.q}
                      </span>
                      <div
                        className={`flex size-6 sm:size-7 shrink-0 items-center justify-center rounded-full transition-colors ${
                          isOpen
                            ? "text-[#16a34a] bg-[#16a34a]/10 dark:text-[#4ade80] dark:bg-[#4ade80]/15"
                            : "text-muted-foreground bg-muted/60"
                        }`}
                      >
                        <ChevronDown
                          className={`size-3.5 sm:size-4 transition-transform duration-200 ${
                            isOpen ? "rotate-180" : ""
                          }`}
                        />
                      </div>
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2, ease: "easeInOut" }}
                          className="overflow-hidden"
                        >
                          <p className="px-4 pb-4 sm:px-5 sm:pb-5 text-xs sm:text-sm text-muted-foreground leading-relaxed">
                            {faq.a}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
