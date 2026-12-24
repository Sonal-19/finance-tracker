import { SHARE_FIELDS } from "$/lib/utils/share";
import { useLocalSearchParams } from "expo-router";

import { Composer } from "@/components/share/composer";
import { LinkShare } from "@/components/share/link-share";
import { useMe, useTransaction } from "@/lib/queries";
import { usePeople } from "@/lib/split";

export default function ShareCardScreen() {
  const params = useLocalSearchParams<{
    txn?: string;
    person?: string;
    link?: string;
    upi?: string;
    payee?: string;
    message?: string;
    amount?: string;
  }>();
  if (params.link)
    return (
      <LinkShare
        url={params.link}
        upiId={params.upi || null}
        payeeName={params.payee || null}
        message={params.message || null}
        due={Number(params.amount) || null}
      />
    );
  return params.person ? (
    <PersonShare id={Number(params.person)} />
  ) : (
    <TxnShare id={Number(params.txn ?? 0)} />
  );
}

function TxnShare({ id }: { id: number }) {
  const t = useTransaction(id).data;
  return (
    <Composer
      fields={SHARE_FIELDS}
      subject={
        t
          ? {
              kind: "txn",
              note: t.note,
              category: t.category.name,
              amount: t.amount,
              type: t.type,
              date: t.date,
              split: !!t.splitId,
            }
          : null
      }
      look={t ? { icon: t.category.icon, color: t.category.color } : null}
    />
  );
}

function PersonShare({ id }: { id: number }) {
  const p = usePeople().data?.find((x) => x.id === id);
  const me = useMe().data;
  return (
    <Composer
      fields={["AMOUNT", "UPI"]}
      subject={
        p
          ? {
              kind: "balance",
              name: p.name,
              me: me?.name ?? null,
              net: p.balance.net,
            }
          : null
      }
      look={null}
    />
  );
}
