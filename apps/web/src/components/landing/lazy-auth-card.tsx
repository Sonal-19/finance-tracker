import { lazy, Suspense, useEffect, useRef, useState } from "react";

import type { AuthMode } from "@/components/landing/auth-card";

const loadAuthCard = () => import("@/components/landing/auth-card");
const AuthCard = lazy(() =>
  loadAuthCard().then((m) => ({ default: m.AuthCard })),
);

/** The sign-in card sits far down the page, so its code (~50 KB) stays off
 * the first load: it is fetched once the page is idle, or as soon as the
 * section comes near (a "Sign up" button scrolls straight to it). */
export function LazyAuthCard(props: {
  mode: AuthMode;
  onModeChange: (m: AuthMode) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const seen = new IntersectionObserver(
      ([e]) => e?.isIntersecting && setShow(true),
      { rootMargin: "800px 0px" },
    );
    seen.observe(el);
    const idle = window.requestIdleCallback ?? ((f) => setTimeout(f, 2000));
    const prefetch = () => idle(() => void loadAuthCard());
    if (document.readyState === "complete") prefetch();
    else window.addEventListener("load", prefetch, { once: true });
    return () => {
      seen.disconnect();
      window.removeEventListener("load", prefetch);
    };
  }, []);

  // Holds the card's space so nothing jumps when it arrives.
  const placeholder = <div className="min-h-[560px]" />;
  return (
    <div ref={ref}>
      {show ? (
        <Suspense fallback={placeholder}>
          <AuthCard {...props} />
        </Suspense>
      ) : (
        placeholder
      )}
    </div>
  );
}
