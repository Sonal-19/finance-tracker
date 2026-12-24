import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Link } from "@/components/menu-link";
import { NativeButton } from "@/components/native/button";
import { PickMenu } from "@/components/native/pick-menu";
import { SymbolView } from "@/components/symbol";
import { Card, Empty, ListRow, RowCard, SectionLabel } from "@/components/ui";
import { formatAmount, formatDay, formatDayOf } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { copyLink, openLinkQr, shareLink, useAnswerClaim } from "@/lib/links";
import { ANDROID } from "@/lib/platform";
import { useRipple } from "@/lib/press";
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
 * Public links of a book or a person, as native rows with a Share button
 * (Android: in the row's menu): tap to edit, touch and hold for Share / Share with QR code / Copy / Delete (a native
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
  /** What they still owe (paise) for a link over everything; shown on the
   * QR picture. A date-limited link owes its own range's total: left off. */
  due?: number | null;
}) {
  const c = useColors();
  const ripple = useRipple();
  // A link without its own UPI ID uses the profile's.
  const profileUpi = useMe().data?.upiId?.trim() || null;
  return (
    <>
      <View style={styles.head}>
        <SectionLabel>SHARE WITH A LINK</SectionLabel>
        <NativeButton
          variant="plain"
          size="small"
          symbol="plus"
          label="New link"
          onPress={() => router.push(props.newHref as never)}
        />
      </View>
      {props.links.length ? (
        <RowCard>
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
            const actions = [
              {
                label: "Share",
                icon: { ios: "square.and.arrow.up", android: "share" },
                onPress: () => void shareLink(url, l.message),
              },
              {
                label: "Share with QR code",
                icon: { ios: "qrcode", android: "qr_code_2" },
                onPress: () =>
                  openLinkQr(
                    { ...l, url },
                    profileUpi,
                    l.fromDate || l.toDate ? null : props.due,
                  ),
              },
              {
                label: "Copy link",
                icon: { ios: "doc.on.doc", android: "content_copy" },
                onPress: () => copyLink(url),
              },
              {
                label: "Delete",
                icon: { ios: "trash", android: "delete" },
                destructive: true,
                onPress: () => props.onDelete(l.id),
              },
            ] as const;
            const title =
              l.title || l.message || `Link from ${day(l.createdAt)}`;
            if (ANDROID)
              return (
                <ListRow
                  key={l.id}
                  symbol={l.protection === "password" ? "lock.fill" : "link"}
                  title={title}
                  subtitle={sub}
                  dim={l.expired}
                  pushHref={props.editHref(l.id) as never}
                  menu={actions.map((a) => ({
                    title: a.label,
                    icon: a.icon.ios,
                    destructive: "destructive" in a,
                    onPress: a.onPress,
                  }))}
                />
              );
            return (
              <View
                key={l.id}
                style={[
                  i > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: c.separator,
                  },
                ]}
              >
                <Link href={props.editHref(l.id) as never} asChild>
                  <Link.Trigger>
                    {/* Layout on an inner view: Link can't carry a style function. */}
                    <Pressable
                      android_ripple={ripple}
                      onPressIn={() => haptic("select")}
                    >
                      {({ pressed }) => (
                        <View
                          style={[
                            styles.row,
                            pressed && !ripple && { backgroundColor: c.border },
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
                          <View style={[styles.rowText, styles.clear]}>
                            <Text
                              style={{ color: c.foreground, fontSize: 16 }}
                              numberOfLines={1}
                            >
                              {title}
                            </Text>
                            <Text
                              style={{ color: c.muted, fontSize: 13 }}
                              numberOfLines={2}
                            >
                              {sub}
                            </Text>
                          </View>
                        </View>
                      )}
                    </Pressable>
                  </Link.Trigger>
                  {/* Touch and hold: the same actions as the ••• button. */}
                  <Link.Menu>
                    {actions.map((a) => (
                      <Link.MenuAction
                        key={a.label}
                        title={a.label}
                        icon={a.icon.ios}
                        destructive={"destructive" in a}
                        onPress={a.onPress}
                      />
                    ))}
                  </Link.Menu>
                </Link>
                {/* Outside the row's Pressable, which would take the tap
                    on iOS; a tap anywhere else on the row edits. */}
                <View style={styles.more}>
                  <NativeButton
                    variant="glass"
                    size="small"
                    symbol="square.and.arrow.up"
                    label="Share"
                    onPress={() => void shareLink(url, l.message)}
                  />
                  <PickMenu
                    icon={{ ios: "ellipsis", android: "more_vert" }}
                    label="Link actions"
                    actions={actions}
                    color={c.muted}
                    size={44}
                    iconSize={17}
                  />
                </View>
              </View>
            );
          })}
        </RowCard>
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
                borderTopColor: c.separator,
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
            <NativeButton
              variant="glass"
              size="small"
              color={c.foreground}
              label="Dismiss"
              disabled={answer.isPending}
              onPress={() => answer.mutate({ id: cl.id, answer: "dismiss" })}
            />
            <NativeButton
              size="small"
              label="Confirm"
              disabled={answer.isPending}
              onPress={() => answer.mutate({ id: cl.id, answer: "confirm" })}
            />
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
  /** Room for the Share and ••• buttons laid over the row's end. */
  clear: { paddingRight: 126 },
  more: {
    position: "absolute",
    right: 6,
    top: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
  },
  claim: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
});
