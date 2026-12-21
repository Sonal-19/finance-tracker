import {
  Copy,
  ExternalLink,
  Link2,
  Lock,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useState } from "react";

import { SectionCard } from "@/components/app/section-card";
import { confirm } from "@/components/common/confirm-dialog";
import { LinkQrButton, LinkQrSheet } from "@/components/common/link-qr-sheet";
import { Button } from "@/components/ui/button";
import {
  type Share,
  shareUrl,
  useDeleteShare,
  useShares,
} from "@/hooks/use-shares";
import { shortDate } from "@/lib/format";

import { ShareLinkSheet } from "./share-link-sheet";
import { copyLink, periodLabel } from "./share-utils";

/** A book's public links: create, copy, edit, delete. */
export function ShareLinks({
  bookId,
  bookName,
  outstanding,
}: {
  bookId: number;
  bookName: string;
  /** Still to get back for the whole book (separate books), else null. */
  outstanding: number | null;
}) {
  const { data: all = [] } = useShares();
  const del = useDeleteShare();
  const [qrFor, setQrFor] = useState<Share | null>(null);
  const [sheet, setSheet] = useState<{ open: boolean; editing: Share | null }>({
    open: false,
    editing: null,
  });
  const links = all.filter((s) => s.bookId === bookId);

  return (
    <SectionCard
      title="Share with a link"
      action={
        <Button
          size="sm"
          variant="outline"
          onClick={() => setSheet({ open: true, editing: null })}
        >
          <Plus /> New link
        </Button>
      }
    >
      {links.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Send someone a read-only page of this book, with an optional password
          and your UPI QR code so they can pay you back.
        </p>
      ) : (
        <ul className="divide-y">
          {links.map((s) => (
            <li key={s.id} className="flex items-center gap-2 py-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
                {s.protection === "password" ? (
                  <Lock className="size-4" />
                ) : (
                  <Link2 className="size-4" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                  {s.title ||
                    s.message ||
                    `Link from ${shortDate(s.createdAt)}`}
                  {s.expired && (
                    <span className="rounded-full bg-destructive/10 px-1.5 py-0.5 text-[10px] font-semibold text-destructive">
                      EXPIRED
                    </span>
                  )}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {[
                    s.viewCount
                      ? `Opened ${s.viewCount} ${s.viewCount === 1 ? "time" : "times"}`
                      : "Not opened yet",
                    periodLabel(s.fromDate, s.toDate),
                    s.expiresOn &&
                      !s.expired &&
                      `expires ${shortDate(s.expiresOn)}`,
                    s.upiId && "UPI",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Copy link"
                onClick={() => copyLink(s.token)}
              >
                <Copy />
              </Button>
              <LinkQrButton onClick={() => setQrFor(s)} />
              <Button variant="ghost" size="icon" asChild>
                <a
                  href={shareUrl(s.token)}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Open link"
                >
                  <ExternalLink />
                </a>
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Edit link"
                onClick={() => setSheet({ open: true, editing: s })}
              >
                <Pencil />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Delete link"
                className="text-destructive"
                onClick={async () => {
                  if (
                    await confirm({
                      title: "Delete this link?",
                      description: "It stops opening for everyone who has it.",
                      confirmText: "Delete",
                      destructive: true,
                    })
                  )
                    del.mutate(s.id);
                }}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ShareLinkSheet
        bookId={bookId}
        bookName={bookName}
        open={sheet.open}
        editing={sheet.editing}
        lastUpi={all.find((s) => s.upiId)}
        onClose={() => setSheet((s) => ({ ...s, open: false }))}
      />
      <LinkQrSheet
        open={!!qrFor}
        onOpenChange={(o) => !o && setQrFor(null)}
        url={qrFor ? shareUrl(qrFor.token) : ""}
        message={qrFor?.message ?? null}
        upiId={qrFor?.upiId}
        payeeName={qrFor?.payeeName}
        // A link limited to dates owes its own range's total: left off.
        due={qrFor && !qrFor.fromDate && !qrFor.toDate ? outstanding : null}
      />
    </SectionCard>
  );
}
