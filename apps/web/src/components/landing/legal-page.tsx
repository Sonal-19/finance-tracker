import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { type ReactNode, useEffect } from "react";

import { Logo } from "@/components/common/logo";

export const SUPPORT_EMAIL = "support@spentowl.com";
export const BUILDER_URL = "https://hishivam.com/projects/spentowl/";

export function LegalPage(props: {
  title: string;
  updated?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    document.title = `${props.title} · SpentOwl`;
  }, [props.title]);
  return (
    <div className="pt-safe min-h-dvh bg-background px-4 py-10">
      <article className="mx-auto w-full max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/" aria-label="SpentOwl home">
            <Logo />
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" /> Home
          </Link>
        </div>
        <header className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">{props.title}</h1>
          {props.updated ? (
            <p className="text-sm text-muted-foreground">
              Last updated {props.updated}
            </p>
          ) : null}
        </header>
        <div className="space-y-5 leading-relaxed [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_a]:text-primary [&_a]:underline">
          {props.children}
        </div>
        <footer className="border-t border-border pt-6 text-sm text-muted-foreground">
          SpentOwl is built by{" "}
          <a href={BUILDER_URL} className="text-primary underline">
            Shivam Shukla
          </a>
          .
        </footer>
      </article>
    </div>
  );
}
