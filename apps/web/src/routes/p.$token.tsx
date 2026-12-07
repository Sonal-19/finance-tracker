import { createFileRoute } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import { CircleCheck, Download, Printer } from "lucide-react";
import { useMemo, useState } from "react";
import { CategoryIcon } from "@/components/common/category-icon";
import { EmptyState } from "@/components/common/states";
import { ReportSettlement } from "@/components/link-page/claim-card";
import { PayCard } from "@/components/link-page/pay-card";
import {
  BillRow,
  byMonth,
  Chip,
  PaymentRow,
  Tile,
} from "@/components/link-page/person-share-parts";
import { PublicPage } from "@/components/link-page/public-page";
import { PersonAvatar } from "@/components/split/split-common";
import { Button } from "@/components/ui/button";
import {
  type PublicPersonShare,
  usePublicPersonShare,
  useUnlockPersonShare,
} from "@/hooks/use-person-shares";
import { formatAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/p/$token")({
  component: PersonSharePage,
});

/** Everything someone split with one person, shared by link. Read-only,
 * no login. */
function PersonSharePage() {
  const { token } = Route.useParams();
  const query = usePublicPersonShare(token);
  const unlock = useUnlockPersonShare(token);
  return (
    <PublicPage query={query} onUnlock={unlock.mutateAsync}>
      {(data) => <SharedWithPerson token={token} data={data} />}
    </PublicPage>
  );
}

const first = (name: string) => name.split(" ")[0] ?? name;

function SharedWithPerson({
  token,
  data,
}: {
  token: string;
  data: PublicPersonShare;
}) {
  const { totals } = data;
  const owner = first(data.ownerName);
  const net = totals.net;
  const settled = Math.abs(net) < 1;
  const base = `/api/public/person-shares/${token}`;
  const [groupId, setGroupId] = useState<number | null>(null);

  const shown = groupId
    ? data.activity.filter((a) => a.kind === "split" && a.group?.id === groupId)
    : data.activity;
  const months = useMemo(() => byMonth(shown), [shown]);

  return (
    <>
      <section className="rounded-3xl border bg-card p-5">
        <div className="flex items-center gap-4">
          <div className="flex -space-x-3">
            <PersonAvatar
              name={data.ownerName}
              id={1}
              className="size-12 ring-2 ring-card"
            />
            <PersonAvatar
              name={data.personName}
              id={2}
              className="size-12 ring-2 ring-card"
            />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-bold">
              {owner} & {first(data.personName)}
            </h1>
            <p className="text-sm text-muted-foreground">
              Shared expenses · {totals.bills}{" "}
              {totals.bills === 1 ? "bill" : "bills"}
            </p>
          </div>
        </div>
        {data.message && (
          <p className="mt-3 text-sm whitespace-pre-line">{data.message}</p>
        )}

        <div
          className={cn(
            "mt-5 rounded-2xl p-4 text-center",
            settled ? "bg-muted" : net > 0 ? "bg-expense/10" : "bg-income/10",
          )}
        >
          {settled ? (
            <p className="inline-flex items-center gap-1.5 font-semibold">
              <CircleCheck className="size-5 text-income" /> You're all settled
              up with {owner} 🎉
            </p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {net > 0 ? `You owe ${owner}` : `${owner} owes you`}
              </p>
              <p
                className={cn(
                  "tabular text-3xl font-bold",
                  net > 0 ? "text-expense" : "text-income",
                )}
              >
                {formatAmount(Math.abs(net))}
              </p>
            </>
          )}
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
          <Tile label="Your share" value={totals.yourShare} />
          <Tile label="You paid" value={totals.youPaid} income />
          <Tile label="You received" value={totals.youReceived} />
        </div>
      </section>

      {data.upi && net > 0 && (
        <PayCard upi={data.upi} due={net} note="Shared expenses" />
      )}

      {(net > 0 || data.pendingClaims.length > 0) && (
        <ReportSettlement
          token={token}
          owner={owner}
          due={net > 0 ? net : null}
          pending={data.pendingClaims}
        />
      )}

      {data.groups.length > 1 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] print:hidden">
          <Chip on={groupId === null} onClick={() => setGroupId(null)}>
            Everything
          </Chip>
          {data.groups.map((g) => (
            <Chip
              key={g.id}
              on={groupId === g.id}
              onClick={() => setGroupId(g.id)}
            >
              <CategoryIcon icon={g.icon} color={g.color} size="sm" />
              {g.name}
            </Chip>
          ))}
        </div>
      )}

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">History</h2>
          <div className="flex gap-1 print:hidden">
            <Button variant="ghost" size="sm" asChild>
              <a href={`${base}/export.csv`} download>
                <Download /> CSV
              </a>
            </Button>
            <Button variant="ghost" size="sm" onClick={() => window.print()}>
              <Printer /> Print
            </Button>
          </div>
        </div>
        {months.length === 0 ? (
          <EmptyState title="Nothing here yet" />
        ) : (
          months.map((m) => (
            <div
              key={m.month}
              className="overflow-hidden rounded-2xl border bg-card"
            >
              <div className="flex items-end justify-between gap-3 border-b px-4 py-3">
                <h3 className="font-semibold">
                  {format(parseISO(`${m.month}-01`), "MMMM yyyy")}
                </h3>
                {m.yourShare > 0 && (
                  <p className="text-xs text-muted-foreground">
                    your share{" "}
                    <b className="tabular text-foreground">
                      {formatAmount(m.yourShare)}
                    </b>
                  </p>
                )}
              </div>
              <ul className="divide-y">
                {m.items.map((a) =>
                  a.kind === "split" ? (
                    <BillRow
                      key={a.key}
                      bill={a}
                      owner={owner}
                      showRunning={!groupId}
                    />
                  ) : (
                    <PaymentRow
                      key={a.key}
                      payment={a}
                      owner={owner}
                      showRunning={!groupId}
                    />
                  ),
                )}
              </ul>
            </div>
          ))
        )}
        {data.truncated && (
          <p className="text-center text-xs text-muted-foreground">
            Showing the latest entries only. The balance above counts all of
            them.
          </p>
        )}
      </section>

      <p className="pb-6 text-center text-xs text-muted-foreground print:hidden">
        A read-only page from {owner}. Amounts are in Indian rupees.
      </p>
    </>
  );
}
