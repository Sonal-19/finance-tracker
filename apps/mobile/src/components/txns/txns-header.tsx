import { Stack } from "expo-router";
import { useEffect, useRef } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeInDown, FadeOut } from "react-native-reanimated";
import type { SearchBarCommands } from "react-native-screens";

import { useBookMenu } from "@/components/book-switcher";
import { Segmented } from "@/components/native/segmented";
import { useScanButton } from "@/components/scan-button";
import { SymbolView } from "@/components/symbol";
import { SyncBanner } from "@/components/sync-banner";
import { FlowCard, Highlights } from "@/components/txns/cards";
import { highlightsOf, ReportCard } from "@/components/txns/report-card";
import { haptic } from "@/lib/haptics";
import { useBooks } from "@/lib/manage";
import { easeLayout } from "@/lib/motion";
import { IOS } from "@/lib/platform";
import { rippleClip, useRipple } from "@/lib/press";
import { useAccounts } from "@/lib/queries";
import { useColors } from "@/lib/theme";
import { useToolbarIcon } from "@/lib/toolbar-icons";

import { CategoriesModule } from "./categories-module";
import { MODES, type TxnPeriod } from "./use-txn-period";

export function TxnsToolbar({ v }: { v: TxnPeriod }) {
  const c = useColors();
  const { type, setType, searching, setSearching, typed, setTyped } = v;
  const search = useRef<SearchBarCommands>(null);
  useEffect(() => {
    if (!typed) search.current?.clearText();
  }, [typed]);
  const bookMenu = useBookMenu();
  const scanButton = useScanButton();
  const tb_search = useToolbarIcon(searching ? "xmark" : "magnifyingglass");
  const tb_filter = useToolbarIcon(
    v.filtered
      ? "line.3.horizontal.decrease.circle.fill"
      : "line.3.horizontal.decrease",
  );
  const show = (t: "debit" | "credit" | undefined) => {
    haptic("select");
    setType(t);
  };
  return (
    <>
      {IOS ? (
        <Stack.SearchBar
          ref={search}
          placement="stacked"
          placeholder="Note or category"
          autoCapitalize="none"
          hideWhenScrolling={false}
          onChangeText={(e) => setTyped(e.nativeEvent.text)}
          onCancelButtonPress={() => setTyped("")}
        />
      ) : null}
      <Stack.Toolbar placement="right">
        {v.only ? null : bookMenu}
        <Stack.Toolbar.Button
          hidden={IOS}
          icon={tb_search}
          tintColor={c.foreground}
          accessibilityLabel={searching ? "Close search" : "Search"}
          onPress={() => {
            haptic("tap");
            setSearching((s) => !s);
            if (searching) setTyped("");
          }}
        />
        <Stack.Toolbar.Menu
          icon={tb_filter}
          tintColor={v.filtered ? c.primary : c.foreground}
          title="Show"
          accessibilityLabel="Filter"
        >
          <Stack.Toolbar.MenuAction
            isOn={!type}
            onPress={() => show(undefined)}
          >
            Everything
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            isOn={type === "debit"}
            onPress={() => show("debit")}
          >
            Expenses
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            isOn={type === "credit"}
            onPress={() => show("credit")}
          >
            Income
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            icon="xmark.circle"
            destructive
            hidden={!v.filtered}
            onPress={() => {
              v.clearFilters();
              setSearching(false);
            }}
          >
            Clear filters
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
        {scanButton}
      </Stack.Toolbar>
    </>
  );
}

export function TxnsHeader({ v }: { v: TxnPeriod }) {
  const c = useColors();
  const {
    mode,
    cats,
    setCats,
    searching,
    typed,
    setTyped,
    q,
    s,
    kind,
    changeMode,
    categories,
    only,
  } = v;
  const accounts = useAccounts().data?.accounts;
  const books = useBooks().data;
  const onlyName =
    only &&
    ("accountId" in only
      ? accounts?.find((a) => a.id === only.accountId)
      : books?.find((b) => b.id === only.bookId)
    )?.name;
  return (
    <View style={styles.headerWrap}>
      {searching ? (
        <Animated.View
          entering={FadeInDown.duration(200)}
          exiting={FadeOut.duration(120)}
          style={[styles.search, { backgroundColor: c.card }]}
        >
          <SymbolView name="magnifyingglass" size={15} tintColor={c.muted} />
          <TextInput
            autoFocus
            value={typed}
            onChangeText={setTyped}
            placeholder="Note or category"
            placeholderTextColor={c.muted}
            returnKeyType="search"
            clearButtonMode="while-editing"
            style={[styles.searchInput, { color: c.foreground }]}
          />
        </Animated.View>
      ) : null}

      <View style={{ paddingHorizontal: 16 }}>
        <SyncBanner />
      </View>

      <Segmented
        style={styles.segment}
        value={mode}
        options={MODES}
        onChange={changeMode}
      />

      <ReportCard v={v} />

      {v.only || cats.length || q ? (
        <View style={styles.chips}>
          {v.only ? (
            <Chip label={onlyName ?? "Filter"} onClear={v.clearOnly} />
          ) : null}
          {q ? <Chip label={`“${q}”`} onClear={() => setTyped("")} /> : null}
          {cats.map((id) => (
            <Chip
              key={id}
              label={s?.categories.find((x) => x.id === id)?.name ?? "Category"}
              onClear={() => setCats((l) => l.filter((x) => x !== id))}
            />
          ))}
        </View>
      ) : null}

      {s ? (
        <Animated.View layout={easeLayout} style={styles.modules}>
          {s.totals.income > 0 && s.totals.expense > 0 ? (
            <FlowCard income={s.totals.income} expense={s.totals.expense} />
          ) : null}
          {s.totals.count && mode !== "day" ? (
            <Highlights items={highlightsOf(v)} />
          ) : null}
          {categories.length ? (
            <CategoriesModule
              title={
                kind === "expense" ? "Where it went" : "Where it came from"
              }
              categories={categories}
              selected={cats}
              onToggle={(id) =>
                setCats((l) =>
                  l.includes(id) ? l.filter((x) => x !== id) : [...l, id],
                )
              }
            />
          ) : null}
          <Text style={[styles.listTitle, { color: c.foreground }]}>
            {s.totals.count ? "Entries" : ""}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

function Chip(props: { label: string; onClear: () => void }) {
  const c = useColors();
  const ripple = useRipple();
  return (
    <Pressable
      android_ripple={ripple}
      onPress={() => {
        haptic("select");
        props.onClear();
      }}
      accessibilityRole="button"
      accessibilityLabel={`Remove filter ${props.label}`}
      style={[rippleClip, styles.chip, { backgroundColor: c.card }]}
    >
      <Text
        style={[styles.chipText, { color: c.foreground }]}
        numberOfLines={1}
      >
        {props.label}
      </Text>
      <SymbolView name="xmark.circle.fill" size={14} tintColor={c.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  headerWrap: { gap: 12, paddingBottom: 4 },
  search: {
    marginHorizontal: 16,
    borderRadius: 12,
    paddingHorizontal: 10,
    height: 38,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  searchInput: { flex: 1, fontSize: 17 },
  segment: { marginHorizontal: 16, height: 32 },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 16,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 6,
    borderRadius: 999,
    maxWidth: 220,
  },
  chipText: { fontSize: 13, fontWeight: "600", flexShrink: 1 },
  modules: { gap: 12, marginTop: 4 },
  listTitle: {
    fontSize: 22,
    fontWeight: "700",
    paddingHorizontal: 16,
    marginTop: 10,
  },
});
