import { ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { FAQS, HOW_IT_WORKS_STEPS } from "@/components/landing/faq-data";

export function FaqSection() {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  return (
    <section
      id="faq-section"
      className="border-t border-border/70 bg-linear-to-b from-card/30 via-background to-card/20 py-14 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 sm:gap-12 lg:gap-10 xl:gap-16 items-start">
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

            <div className="relative mt-8 sm:mt-10 space-y-6 sm:space-y-8">
              <div className="pointer-events-none absolute left-4 sm:left-5 top-4 bottom-5 w-0.5 bg-linear-to-b from-primary/40 via-primary/20 to-border/50" />

              {HOW_IT_WORKS_STEPS.map((item, idx) => (
                <div
                  key={idx}
                  className="relative flex items-start gap-4 sm:gap-5"
                >
                  <div className="relative z-10 flex size-8 sm:size-10 shrink-0 items-center justify-center rounded-xl border border-border/90 bg-card font-black text-xs sm:text-sm text-foreground shadow-sm shadow-black/5 dark:border-border/60">
                    {item.step}
                  </div>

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
