import { Link } from "@tanstack/react-router";
import { ArrowRight, Zap } from "lucide-react";
import { motion } from "motion/react";

import { Logo } from "@/components/common/logo";
import type { AuthMode } from "@/components/landing/auth-card";
import { BUILDER_URL } from "@/components/landing/legal-page";
import { type Theme, useThemeStore } from "@/stores/theme-store";

export function LandingFooter({
  theme,
  onTop,
  onAuth,
  onFeatures,
  onDemo,
}: {
  theme: Theme;
  onTop: () => void;
  onAuth: (m: AuthMode) => void;
  onFeatures: () => void;
  onDemo: () => void;
}) {
  const setTheme = useThemeStore((s) => s.setTheme);
  const scrollToTop = onTop;
  const scrollToAuth = onAuth;
  const scrollToFeatures = onFeatures;
  const scrollToSimulator = onDemo;
  return (
    <>
      <section className="relative overflow-hidden border-t border-border/70 py-16 sm:py-28 bg-linear-to-b from-card/30 via-background to-card/20">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(50%_50%_at_50%_50%,color-mix(in_oklab,var(--primary)_15%,transparent),transparent)]" />

        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          whileInView={{ opacity: 1, scale: 1, y: 0 }}
          viewport={{ once: true }}
          className="mx-auto max-w-5xl px-4 text-center sm:px-6 lg:px-8"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1 text-xs font-bold text-primary">
            <Zap className="size-3.5 fill-primary text-primary" /> Start Today
            in Under 60 Seconds
          </span>
          <h2 className="mt-4 text-3xl font-black tracking-tight text-foreground sm:text-5xl">
            Stop wondering where your money went.
            <br />
            <span className="text-[#22c55e]">
              Start deciding where it goes.
            </span>
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground sm:text-lg">
            From handwritten khata notes to smart bank and wallet balances.
            Create your account now with instant OTP verification. 100% free
            forever.
          </p>

          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <button
              type="button"
              onClick={() => scrollToAuth("register")}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#22c55e] hover:bg-[#16a34a] px-8 py-3.5 sm:py-4 text-sm sm:text-base font-bold text-[#052e16] shadow-xl shadow-emerald-500/25 transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            >
              <span>Create free account</span>
              <ArrowRight className="size-4 stroke-[2.5]" />
            </button>
            <button
              type="button"
              onClick={() => scrollToAuth("login")}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-border/80 bg-card hover:bg-muted/80 px-7 py-3.5 sm:py-4 text-sm sm:text-base font-semibold text-foreground shadow-md transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            >
              <span>Log in to existing account</span>
            </button>
          </div>
        </motion.div>
      </section>

      <footer className="pb-safe border-t border-border/70 bg-card/60">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center justify-between gap-6 sm:flex-row">
            <div className="flex flex-col items-center sm:items-start gap-1">
              <button
                type="button"
                onClick={scrollToTop}
                className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl cursor-pointer"
                aria-label="Scroll to top"
              >
                <Logo interactive />
              </button>
              <p className="text-xs text-muted-foreground">
                Personal finance tracker built for everyday Indian finances.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-muted-foreground">
              <button
                type="button"
                onClick={scrollToFeatures}
                className="hover:text-foreground"
              >
                Features
              </button>
              <button
                type="button"
                onClick={scrollToSimulator}
                className="hover:text-foreground"
              >
                Live Demo
              </button>
              <button
                type="button"
                onClick={() => scrollToAuth("register")}
                className="hover:text-foreground"
              >
                Sign Up
              </button>
              <span className="text-border">|</span>
              <span className="inline-flex items-center gap-1.5 text-income font-medium">
                <span className="size-2 rounded-full bg-income animate-pulse" />
                All Systems Operational
              </span>
            </div>
          </div>

          <div className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-border/60 pt-6 text-xs text-muted-foreground sm:flex-row">
            <p>
              © {new Date().getFullYear()} SpentOwl · Built with INR ₹
              Standards. Your data stays yours.
            </p>
            <p className="flex flex-wrap justify-center gap-x-3 gap-y-1">
              <Link to="/privacy" className="hover:text-foreground">
                Privacy
              </Link>
              <Link to="/support" className="hover:text-foreground">
                Support
              </Link>
              <a href={BUILDER_URL} className="hover:text-foreground">
                Built by Shivam Shukla
              </a>
            </p>
            <div className="flex items-center gap-2">
              <span>Theme:</span>
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={`rounded px-1.5 py-0.5 ${
                  theme === "light"
                    ? "bg-primary text-primary-foreground font-bold"
                    : "hover:text-foreground"
                }`}
              >
                Light
              </button>
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={`rounded px-1.5 py-0.5 ${
                  theme === "dark" || theme === "amoled"
                    ? "bg-primary text-primary-foreground font-bold"
                    : "hover:text-foreground"
                }`}
              >
                Dark
              </button>
              <button
                type="button"
                onClick={() => setTheme("system")}
                className={`rounded px-1.5 py-0.5 ${
                  theme === "system"
                    ? "bg-primary text-primary-foreground font-bold"
                    : "hover:text-foreground"
                }`}
              >
                System
              </button>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
