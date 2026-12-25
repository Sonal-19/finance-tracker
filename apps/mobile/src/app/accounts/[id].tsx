import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { ScrollView } from "react-native";

import { EntityToolbar, EntityTxns } from "@/components/entity-page";
import { accountMorph } from "@/components/morph";
import { ActionButton } from "@/components/native/action-button";
import { usePageScroll } from "@/components/page-title";
import { PullRefresh } from "@/components/pull-refresh";
import { SplitHero } from "@/components/split/split-hero";
import { Empty, EntityIcon, ui } from "@/components/ui";
import { useEntityActions } from "@/lib/entity-actions";
import { formatAmount } from "@/lib/format";
import { accountTypeLabel } from "@/lib/icons";
import { useAccounts } from "@/lib/queries";
import { useColors } from "@/lib/theme";

export default function AccountScreen() {
  const page = usePageScroll();
  const c = useColors();
  const qc = useQueryClient();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const accounts = useAccounts();
  const account = accounts.data?.accounts.find((a) => a.id === id);
  const actionsOf = useEntityActions("accounts", () => router.back());
  const add = (type: "debit" | "credit") =>
    router.push({ pathname: "/add", params: { type, accountId: String(id) } });

  return (
    <>
      <EntityToolbar actions={account ? actionsOf(account) : []} />
      <ScrollView
        {...page.scroll}
        style={{ backgroundColor: c.background }}
        contentContainerStyle={[ui.screen, page.padTop]}
        refreshControl={
          <PullRefresh
            onRefresh={() =>
              void Promise.all([
                accounts.refetch(),
                qc.invalidateQueries({ queryKey: ["transactions"] }),
              ])
            }
          />
        }
      >
        {account ? (
          <>
            <SplitHero
              lead={
                <EntityIcon
                  icon={account.icon}
                  color={account.color}
                  size={60}
                />
              }
              leadMorph={accountMorph(id, "icon")}
              title={account.name}
              titleMorph={accountMorph(id, "name")}
              meta={[
                accountTypeLabel(account.type),
                account.defaultSince ? "Default" : null,
                account.status === "archived" ? "Archived" : null,
              ]
                .filter(Boolean)
                .join(" · ")}
              amountLabel="Balance"
              amount={formatAmount(account.balance)}
              amountMorph={accountMorph(id, "amount")}
              amountColor={account.balance < 0 ? c.expense : undefined}
            >
              {account.status === "active" ? (
                <>
                  <ActionButton
                    stacked
                    label="Expense"
                    symbol="arrow.up.right"
                    color={c.expense}
                    onPress={() => add("debit")}
                  />
                  <ActionButton
                    stacked
                    label="Income"
                    symbol="arrow.down.left"
                    color={c.income}
                    onPress={() => add("credit")}
                  />
                </>
              ) : null}
            </SplitHero>
            <EntityTxns
              only={{ accountId: id }}
              empty="Nothing paid with this yet."
            />
          </>
        ) : (
          <Empty>
            {accounts.isPending
              ? "Loading…"
              : (accounts.error?.message ?? "Payment method not found")}
          </Empty>
        )}
      </ScrollView>
    </>
  );
}
