import { Text } from "react-native";

import { AddAttachments } from "@/components/add/add-attachments";
import { BillAmount } from "@/components/bill/bill-basics";
import { BillFiling } from "@/components/bill/bill-filing";
import { styles } from "@/components/bill/bill-filing.styles";
import { BillPayer } from "@/components/bill/bill-payer";
import { SplitSheet } from "@/components/bill/split-sheet";
import { useBill } from "@/components/bill/use-bill";
import { NativeButton } from "@/components/native/button";
import { SheetHeader } from "@/components/sheet-header";
import { SheetScrollView } from "@/components/sheet-scroll";
import { ui } from "@/components/ui";
import { formatAmount } from "@/lib/format";

export default function BillScreen() {
  const state = useBill();
  const {
    c,
    editId,
    fromTxn,
    groupId,
    who,
    payer,
    method,
    setMethod,
    values,
    setValues,
    saving,
    splitOpen,
    setSplitOpen,
    guest,
    files,
    newPerson,
    s,
    paise,
    preview,
    nameOf,
    pinnedId,
    choices,
    toggle,
    hint,
    submit,
    remove,
  } = state;

  return (
    <SheetScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={ui.sheet}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentInsetAdjustmentBehavior="automatic"
      keyboardDismissMode="interactive"
    >
      <SheetHeader
        title={editId ? "Edit bill" : fromTxn ? "Split expense" : "New bill"}
        canSave={!saving}
        saving={saving}
        onSave={() => void submit()}
      />
      <BillAmount {...state} />

      <BillPayer {...state} />
      {hint ? (
        <Text
          style={[styles.hint, { color: preview.error ? c.expense : c.muted }]}
        >
          {hint}
        </Text>
      ) : null}

      <BillFiling {...state} />

      {guest ? null : (
        <AddAttachments
          editId={editId}
          photos={files.photos}
          setPhotos={files.setPhotos}
          owner="split"
        />
      )}

      {editId ? (
        <NativeButton
          wide
          variant="plain"
          destructive
          label="Delete bill"
          onPress={remove}
        />
      ) : null}

      <SplitSheet
        open={splitOpen}
        onClose={() => setSplitOpen(false)}
        people={choices}
        pinnedId={pinnedId}
        chosen={who}
        onToggle={toggle}
        method={method}
        onMethod={(m) => {
          setMethod(m);
          setValues({});
        }}
        values={values}
        onValue={(k, v) => setValues((s) => ({ ...s, [k]: v }))}
        amounts={paise > 0 ? preview.amounts : {}}
        error={paise > 0 ? preview.error : null}
        note={
          paise > 0
            ? `${formatAmount(paise)} paid by ${nameOf(payer)}`
            : "Enter the amount to see each share"
        }
        onAdd={groupId ? undefined : newPerson}
      />
    </SheetScrollView>
  );
}
