import { Moon, Sun } from "lucide-react";

import { Logo } from "@/components/common/logo";
import type { AuthMode } from "@/components/landing/auth-card";
import { Button } from "@/components/ui/button";
import { useThemeStore } from "@/stores/theme-store";

/** The landing page's fixed header (logo, theme toggle, log in / sign up)
 * and the spacer under it. */
export function LandingHeader({
  isDark,
  onTop,
  onAuth,
}: {
  isDark: boolean;
  onTop: () => void;
  onAuth: (m: AuthMode) => void;
}) {
  const setTheme = useThemeStore((s) => s.setTheme);
  const toggleTheme = () => setTheme(isDark ? "light" : "dark");
  const scrollToTop = onTop;
  const scrollToAuth = onAuth;
  return (
    <>
      <header className="pt-safe fixed inset-x-0 top-0 z-50 border-b border-border/80 bg-background/85 backdrop-blur-xl text-foreground transition-colors duration-300 shadow-xs">
        <div className="mx-auto flex h-14 sm:h-16 max-w-7xl items-center justify-between px-3 sm:px-6 lg:px-8 gap-1.5 sm:gap-3">
          {/* Left: ONLY Logo (interactive, scrolls smoothly to top) */}
          <div className="flex items-center min-w-0 shrink-0">
            <button
              type="button"
              onClick={scrollToTop}
              className="flex items-center text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl cursor-pointer"
              aria-label="SpentOwl Home"
            >
              <Logo interactive />
            </button>
          </div>

          {/* Right: Theme Toggle, Log in (responsive), and Get started free */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            {/* Interactive Theme Toggle Button */}
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              className="rounded-full size-8 sm:size-9 shrink-0 text-foreground/80 hover:text-foreground hover:bg-muted/80 transition-all duration-200 cursor-pointer"
              aria-label="Toggle theme"
            >
              {isDark ? (
                <Sun className="size-4 text-warning transition-transform duration-300 hover:rotate-45" />
              ) : (
                <Moon className="size-4 text-primary transition-transform duration-300 hover:-rotate-12" />
              )}
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => scrollToAuth("login")}
              className="hidden sm:inline-flex h-8 sm:h-9 px-2.5 sm:px-3.5 text-xs sm:text-sm font-semibold rounded-full text-foreground/85 hover:text-foreground hover:bg-muted/80 transition-colors cursor-pointer"
            >
              Log in
            </Button>

            <Button
              size="sm"
              onClick={() => scrollToAuth("register")}
              className="hidden sm:block h-8 sm:h-9 bg-[#22c55e] hover:bg-[#16a34a] px-3 sm:px-4 text-xs sm:text-sm font-bold text-white shadow-md shadow-emerald-500/25 shrink-0 rounded-full transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            >
              <span>Get started free</span>
            </Button>

            <Button
              size="sm"
              onClick={() => scrollToAuth("register")}
              className="sm:hidden h-8 sm:h-9 bg-[#22c55e] hover:bg-[#16a34a] px-3 sm:px-4 text-xs sm:text-sm font-bold text-[#052e16] shadow-md shadow-emerald-500/25 shrink-0 rounded-full transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            >
              <span>Get started</span>
            </Button>
          </div>
        </div>
      </header>
      {/* Spacer so content starts below the fixed header */}
      <div aria-hidden="true" className="pt-safe">
        <div className="h-14 sm:h-16" />
      </div>
    </>
  );
}
