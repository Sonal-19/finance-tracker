import {
  Copy,
  ExternalLink,
  HandCoins,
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
  type PersonShare,
  personShareUrl,
  useDecideSettlementClaim,
  useDeletePersonShare,
  usePersonShares,
  useSettlementClaims,
} from "@/hooks/use-person-shares";
import { useShares } from "@/hooks/use-shares";
import { formatAmount, shortDate } from "@/lib/format";

import { PersonLinkSheet } from "./person-link-sheet";
import { copyPersonLink } from "./person-link-utils";

/** A person's public links: create, copy, edit, delete. */
export function PersonLinks({
  personId,
  name,
  net,
}: {
  personId: number;
  name: string;
  /** The balance (+ they owe you); what they owe goes on the QR picture. */
  net: number;
}) {
  const { data: links = [] } = usePersonShares(personId);
  // Start a new link with the UPI details of any earlier link.
  const { data: bookLinks = [] } = useShares();
  const del = useDeletePersonShare();
  const [qrFor, setQrFor] = useState<PersonShare | null>(null);
  const [sheet, setSheet] = useState<{
    open: boolean;
    editing: PersonShare | null;
  }>({ open: false, editing: null });
  const first = name.split(" ")[0] ?? name;
  const lastUpi =
    links.find((s) => s.upiId) ?? bookLinks.find((s) => s.upiId) ?? undefined;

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
          Send {first} a read-only page of every bill you've split, payments and
          the balance — with an optional password and your UPI QR so they can
          pay you back. They don't need the app.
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
                  {s.message || `Link from ${shortDate(s.createdAt)}`}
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
                    s.lastViewedAt && `last ${shortDate(s.lastViewedAt)}`,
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
                onClick={() => copyPersonLink(s.token)}
              >
                <Copy />
              </Button>
              <LinkQrButton onClick={() => setQrFor(s)} />
              <Button variant="ghost" size="icon" asChild>
                <a
                  href={personShareUrl(s.token)}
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
                      description: `It stops opening for ${first} and anyone they sent it to.`,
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
      <PersonLinkSheet
        personId={personId}
        first={first}
        open={sheet.open}
        editing={sheet.editing}
        lastUpi={lastUpi}
        onClose={() => setSheet((s) => ({ ...s, open: false }))}
      />
      <LinkQrSheet
        open={!!qrFor}
        onOpenChange={(o) => !o && setQrFor(null)}
        url={qrFor ? personShareUrl(qrFor.token) : ""}
        message={qrFor?.message ?? null}
        upiId={qrFor?.upiId}
        payeeName={qrFor?.payeeName}
        due={net > 0 ? net : null}
      />
    </SectionCard>
  );
}

/** "I've paid you back" reports from this person's links. Confirming
 * records a payment received from them; dismissing records nothing. */
export function SettlementClaims({
  personId,
  name,
}: {
  personId: number;
  name: string;
}) {
  const { data: claims = [] } = useSettlementClaims(personId);
  const decide = useDecideSettlementClaim();
  if (!claims.length) return null;
  const first = name.split(" ")[0] ?? name;
  return (
    <SectionCard title="Payments reported">
      <p className="-mt-2 mb-3 text-sm text-muted-foreground">
        {first} says they paid you. Check your bank first, then confirm to
        update the balance.
      </p>
      <ul className="divide-y">
        {claims.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-3 py-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
              <HandCoins className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="tabular font-semibold">{formatAmount(c.amount)}</p>
              <p className="text-xs wrap-break-word text-muted-foreground">
                {[
                  c.note,
                  c.reference && `Ref ${c.reference}`,
                  shortDate(c.createdAt),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={decide.isPending}
                onClick={() => decide.mutate({ dismiss: c.id })}
              >
                Not received
              </Button>
              <Button
                size="sm"
                disabled={decide.isPending}
                onClick={() => decide.mutate({ confirm: c.id })}
              >
                Confirm
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
