import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { homeFor } from "@/components/app/nav-items";
import { AppInstallBanner } from "@/components/common/app-install-banner";
import { AnimatedHero } from "@/components/landing/animated-hero";
import type { AuthMode } from "@/components/landing/auth-card";
import { FaqSection } from "@/components/landing/faq-section";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHeader } from "@/components/landing/landing-header";
import {
  CalculatorSection,
  ComparisonSection,
  FeaturesSection,
  SimulatorSection,
} from "@/components/landing/landing-sections";
import { LazyAuthCard } from "@/components/landing/lazy-auth-card";
import { useAuth } from "@/hooks/use-auth";
import { isDarkChoice, useThemeStore } from "@/stores/theme-store";

export const Route = createFileRoute("/")({
  component: Landing,
});

function Landing() {
  const { user, isLoading } = useAuth();
  const [mode, setMode] = useState<AuthMode>("register");

  const authRef = useRef<HTMLElement>(null);
  const simRef = useRef<HTMLElement>(null);
  const featuresRef = useRef<HTMLElement>(null);

  const theme = useThemeStore((s) => s.theme);
  const systemDark = useThemeStore((s) => s.systemDark);
  const isDark = isDarkChoice(theme, systemDark);

  if (!isLoading && user) return <Navigate to={homeFor(user)} replace />;

  const smooth = { behavior: "smooth", block: "start" } as const;
  const scrollToAuth = (m: AuthMode) => {
    setMode(m);
    authRef.current?.scrollIntoView(smooth);
  };
  const scrollToSimulator = () => simRef.current?.scrollIntoView(smooth);
  const scrollToFeatures = () => featuresRef.current?.scrollIntoView(smooth);
  const scrollToTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

  return (
    <div className="relative min-h-dvh bg-background text-foreground antialiased selection:bg-primary/20 selection:text-primary">
      <LandingHeader
        isDark={isDark}
        onTop={scrollToTop}
        onAuth={scrollToAuth}
      />
      <AnimatedHero
        onStartFree={() => scrollToAuth("register")}
        onExploreDemo={scrollToSimulator}
      />
      <AppInstallBanner />
      <SimulatorSection ref={simRef} />
      <FeaturesSection ref={featuresRef} />
      <CalculatorSection onStartFree={() => scrollToAuth("register")} />
      <ComparisonSection />
      {/* -------------------------------------------------------------------- */}
      {/*            5. FOCUSED SIGN-UP & LOGIN GATEWAY                        */}
      {/* -------------------------------------------------------------------- */}
      <section
        ref={authRef}
        id="auth-section"
        className="relative scroll-mt-20 border-t border-border/70 bg-gradient-to-b from-card/30 via-background to-card/10 py-3 sm:py-10"
      >
        <div className="mx-auto max-w-3xl px-4">
          <LazyAuthCard mode={mode} onModeChange={setMode} />
        </div>
      </section>
      <FaqSection />
      <LandingFooter
        theme={theme}
        onTop={scrollToTop}
        onAuth={scrollToAuth}
        onFeatures={scrollToFeatures}
        onDemo={scrollToSimulator}
      />
    </div>
  );
}
