import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Link } from "@/components/menu-link";
import { SymbolView } from "@/components/symbol";
import { Card, Empty, SectionLabel } from "@/components/ui";
import { formatAmount, formatDay, formatDayOf } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { copyLink, shareLink, useAnswerClaim } from "@/lib/links";
import { useMe } from "@/lib/queries";
import { useColors } from "@/lib/theme";

type LinkItem = {
  id: number;
  token: string;
  title?: string | null;
  message: string | null;
  protection: "password" | "open";
  expired: boolean;
  expiresOn: string | null;
  upiId: string | null;
  payeeName?: string | null;
  viewCount: number;
  createdAt: unknown;
  fromDate?: string | null;
  toDate?: string | null;
};

const day = formatDayOf;

function period(from?: string | null, to?: string | null) {
  if (from && to) return `${formatDay(from)} – ${formatDay(to)}`;
  if (from) return `from ${formatDay(from)}`;
  if (to) return `until ${formatDay(to)}`;
  return null;
}

/**
 * Public links of a book or a person, as native rows: tap to edit, touch
 * and hold for Share / Share with QR code / Copy / Delete (a native
 * context menu).
 */
export function LinkList(props: {
  links: LinkItem[];
  urlOf: (token: string) => string;
  /** The sheet that edits one (`?id=` is added). */
  editHref: (id: number) => string;
  newHref: string;
  onDelete: (id: number) => void;
  intro: string;
}) {
  const c = useColors();
  // A link without its own UPI ID uses the profile's.
  const profileUpi = useMe().data?.upiId?.trim() || null;
  const shareWithQr = (
    url: string,
    message: string | null,
    upiId: string | null,
    payeeName?: string | null,
  ) => {
    const own = upiId?.trim();
    router.push({
      pathname: "/share-card",
      params: {
        link: url,
        upi: own || profileUpi || "",
        payee: (own && payeeName?.trim()) || "",
        message: message ?? "",
      },
    });
  };
  return (
    <>
      <View style={styles.head}>
        <SectionLabel>SHARE WITH A LINK</SectionLabel>
        <Link href={props.newHref as never} asChild>
          <Pressable hitSlop={10} onPressIn={() => haptic("tap")}>
            <View style={styles.add}>
              <SymbolView name="plus" size={14} tintColor={c.primary} />
              <Text
                style={{ color: c.primary, fontSize: 15, fontWeight: "600" }}
              >
                New link
              </Text>
            </View>
          </Pressable>
        </Link>
      </View>
      {props.links.length ? (
        <Card>
          {props.links.map((l, i) => {
            const url = props.urlOf(l.token);
            const sub = [
              l.viewCount
                ? `Opened ${l.viewCount} ${l.viewCount === 1 ? "time" : "times"}`
                : "Not opened yet",
              period(l.fromDate, l.toDate),
              l.expired
                ? "Expired"
                : l.expiresOn
                  ? `expires ${formatDay(l.expiresOn)}`
                  : null,
              l.upiId ? "UPI" : null,
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <Link key={l.id} href={props.editHref(l.id) as never} asChild>
                <Link.Trigger>
                  {/* Layout on an inner view: Link can't carry a style function. */}
                  <Pressable onPressIn={() => haptic("select")}>
                    {({ pressed }) => (
                      <View
                        style={[
                          styles.row,
                          i > 0 && {
                            borderTopWidth: StyleSheet.hairlineWidth,
                            borderTopColor: c.border,
                          },
                          pressed && { backgroundColor: c.border },
                          l.expired && { opacity: 0.55 },
                        ]}
                      >
                        <SymbolView
                          name={
                            l.protection === "password" ? "lock.fill" : "link"
                          }
                          size={20}
                          tintColor={c.primary}
                        />
                        <View style={styles.rowText}>
                          <Text
                            style={{ color: c.foreground, fontSize: 16 }}
                            numberOfLines={1}
                          >
                            {l.title ||
                              l.message ||
                              `Link from ${day(l.createdAt)}`}
                          </Text>
                          <Text
                            style={{ color: c.muted, fontSize: 13 }}
                            numberOfLines={2}
                          >
                            {sub}
                          </Text>
                        </View>
                        <SymbolView
                          name="chevron.right"
                          size={14}
                          tintColor={c.muted}
                        />
                      </View>
                    )}
                  </Pressable>
                </Link.Trigger>
                {/* Touch and hold: the native menu. A tap edits. */}
                <Link.Menu>
                  <Link.MenuAction
                    title="Share"
                    icon="square.and.arrow.up"
                    onPress={() => void shareLink(url, l.message)}
                  />
                  <Link.MenuAction
                    title="Share with QR code"
                    icon="qrcode"
                    onPress={() =>
                      shareWithQr(url, l.message, l.upiId, l.payeeName)
                    }
                  />
                  <Link.MenuAction
                    title="Copy link"
                    icon="doc.on.doc"
                    onPress={() => void copyLink(url)}
                  />
                  <Link.MenuAction
                    title="Delete"
                    icon="trash"
                    destructive
                    onPress={() => props.onDelete(l.id)}
                  />
                </Link.Menu>
              </Link>
            );
          })}
        </Card>
      ) : (
        <Text style={[styles.intro, { color: c.muted }]}>{props.intro}</Text>
      )}
    </>
  );
}

type Claim = {
  id: number;
  amount: number;
  reference: string | null;
  createdAt: unknown;
  payerName?: string | null;
  note?: string | null;
};

/** "I've paid" reports from a public page: confirm records it. */
export function ClaimList(props: {
  kind: "book" | "person";
  claims: Claim[];
  isPending?: boolean;
}) {
  const c = useColors();
  const answer = useAnswerClaim(props.kind);
  if (!props.claims.length)
    return props.isPending ? <Empty>Loading…</Empty> : null;
  return (
    <>
      <SectionLabel>THEY SAY THEY'VE PAID</SectionLabel>
      <Card>
        {props.claims.map((cl, i) => (
          <View
            key={cl.id}
            style={[
              styles.claim,
              i > 0 && {
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: c.border,
              },
            ]}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text
                style={{ color: c.foreground, fontSize: 16, fontWeight: "600" }}
              >
                {formatAmount(cl.amount)}
                {cl.payerName ? ` from ${cl.payerName}` : ""}
              </Text>
              <Text style={{ color: c.muted, fontSize: 13 }}>
                {[
                  day(cl.createdAt),
                  cl.reference ? `Ref ${cl.reference}` : null,
                  cl.note,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </View>
            <Pressable
              disabled={answer.isPending}
              onPress={() => answer.mutate({ id: cl.id, answer: "dismiss" })}
              style={({ pressed }) => [
                styles.pill,
                { backgroundColor: c.background, opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <Text style={{ color: c.foreground, fontWeight: "600" }}>
                Dismiss
              </Text>
            </Pressable>
            <Pressable
              disabled={answer.isPending}
              onPress={() => answer.mutate({ id: cl.id, answer: "confirm" })}
              style={({ pressed }) => [
                styles.pill,
                { backgroundColor: c.primary, opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <Text style={{ color: c.onPrimary, fontWeight: "700" }}>
                Confirm
              </Text>
            </Pressable>
          </View>
        ))}
      </Card>
      <Text style={[styles.intro, { color: c.muted }]}>
        Confirm only once the money has reached you: it's then recorded as
        received.
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    paddingRight: 4,
  },
  add: { flexDirection: "row", alignItems: "center", gap: 4 },
  intro: { fontSize: 13, marginHorizontal: 4 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 52,
  },
  rowText: { flex: 1, gap: 2 },
  claim: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  pill: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
});
