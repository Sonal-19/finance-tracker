import { Link } from "@tanstack/react-router";
import {
  Bot,
  CheckCircle2,
  Lock,
  LogIn,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

import { LoginForm } from "@/components/auth/login-form";
import { RegisterForm } from "@/components/auth/register-form";
import { SocialButtons } from "@/components/auth/social-buttons";
import { Button } from "@/components/ui/button";

export type AuthMode = "login" | "register";

export function AuthCard({
  mode,
  onModeChange,
}: {
  mode: AuthMode;
  onModeChange: (m: AuthMode) => void;
}) {
  return (
    <div className="relative w-full rounded-3xl border border-border/80 bg-card/90 p-5 shadow-2xl backdrop-blur-xl transition-all sm:p-7 dark:border-border/60 dark:bg-card/80">
      <div className="pointer-events-none absolute -inset-0.5 -z-10 rounded-3xl bg-linear-to-b from-primary/25 via-primary/5 to-transparent opacity-50 blur-xl" />

      <div className="mb-4 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary dark:bg-primary/20">
          <ShieldCheck className="size-3.5" /> Bank-grade encryption
        </span>
        <span className="text-[11px] font-medium text-muted-foreground">
          ₹ INR Native
        </span>
      </div>

      <div className="mb-5">
        <h2 className="text-2xl font-extrabold tracking-tight text-foreground">
          {mode === "login" ? "Welcome back" : "Create your free account"}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {mode === "login"
            ? "Access your dashboard, accounts and transaction insights."
            : "No fees, no card needed. Track your rupees in seconds."}
        </p>
      </div>

      <div className="relative mb-6 grid grid-cols-2 rounded-xl border border-border bg-muted/70 p-1">
        <button
          type="button"
          onClick={() => onModeChange("login")}
          className={`relative z-10 flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition-colors ${
            mode === "login"
              ? "text-primary-foreground dark:text-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {mode === "login" && (
            <motion.div
              layoutId="auth-tab-active-indicator"
              className="absolute inset-0 rounded-lg bg-primary shadow-sm"
              transition={{ type: "spring", stiffness: 450, damping: 32 }}
            />
          )}
          <span className="relative z-10 flex items-center gap-1.5">
            <LogIn className="size-3.5" /> Log in
          </span>
        </button>

        <button
          type="button"
          onClick={() => onModeChange("register")}
          className={`relative z-10 flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition-colors ${
            mode === "register"
              ? "text-primary-foreground dark:text-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {mode === "register" && (
            <motion.div
              layoutId="auth-tab-active-indicator"
              className="absolute inset-0 rounded-lg bg-primary shadow-sm"
              transition={{ type: "spring", stiffness: 450, damping: 32 }}
            />
          )}
          <span className="relative z-10 flex items-center gap-1.5">
            <UserPlus className="size-3.5" /> Register
          </span>
        </button>
      </div>

      <SocialButtons />

      <AnimatePresence mode="wait">
        <motion.div
          key={mode}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
        >
          {mode === "login" ? <LoginForm /> : <RegisterForm />}
        </motion.div>
      </AnimatePresence>

      <Button
        asChild
        variant="ghost"
        className="mt-4 w-full text-muted-foreground"
      >
        <Link to="/agent">
          <Bot /> I am an AI agent
        </Link>
      </Button>

      <div className="mt-6 hidden sm:flex items-center justify-around border-t border-border/70 pt-4 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Lock className="size-3 text-primary" /> 100% Private
        </span>
        <span className="inline-flex items-center gap-1">
          <ShieldCheck className="size-3 text-primary" /> Encrypted
        </span>
        <span className="inline-flex items-center gap-1">
          <CheckCircle2 className="size-3 text-primary" /> No Third-Party Ads
        </span>
      </div>
    </div>
  );
}
