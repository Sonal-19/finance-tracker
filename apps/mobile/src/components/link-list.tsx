import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Link } from "@/components/menu-link";
import { NativeButton } from "@/components/native/button";
import { PickMenu } from "@/components/native/pick-menu";
import { SymbolView } from "@/components/symbol";
import { ListRow, RowCard, SectionLabel } from "@/components/ui";
import { formatDay } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { copyLink, openLinkQr, shareLink } from "@/lib/links";
import { ANDROID } from "@/lib/platform";
import { useRipple } from "@/lib/press";
import { useMe } from "@/lib/queries";
import { useColors } from "@/lib/theme";

import { day } from "./claim-list";
import { styles } from "./claim-list.styles";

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

function period(from?: string | null, to?: string | null) {
  if (from && to) return `${formatDay(from)} – ${formatDay(to)}`;
  if (from) return `from ${formatDay(from)}`;
  if (to) return `until ${formatDay(to)}`;
  return null;
}

export function LinkList(props: {
  links: LinkItem[];
  urlOf: (token: string) => string;
  editHref: (id: number) => string;
  newHref: string;
  onDelete: (id: number) => void;
  intro: string;
  due?: number | null;
}) {
  const c = useColors();
  const ripple = useRipple();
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
                    borderTopColor: c.border,
                  },
                ]}
              >
                <Link href={props.editHref(l.id) as never} asChild>
                  <Link.Trigger>
                    <Pressable
                      android_ripple={ripple}
                      onPressIn={() => haptic("select")}
                    >
                      {({ pressed }) => (
                        <View
                          style={[
                            styles.row,
                            pressed &&
                              !ripple && { backgroundColor: c.surface },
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
