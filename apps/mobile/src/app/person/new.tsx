import { Segmented } from "@/components/native/segmented";
import { SheetHeader } from "@/components/sheet-header";
import { SheetScrollView } from "@/components/sheet-scroll";
import { FindPerson } from "@/components/split/find-person";
import { ManualPerson } from "@/components/split/manual-person";
import { useNewPerson } from "@/components/split/use-new-person";
import { SectionLabel, ui } from "@/components/ui";

export default function NewPerson() {
  const state = useNewPerson();
  const { c, id, canTag, mode, setMode, setTried, saving, submit } = state;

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
        title={id ? "Edit person" : "Add a person"}
        canSave={!saving}
        saving={saving}
        onSave={submit}
      />
      {!id ? (
        <Segmented
          style={{ width: "100%", height: 36 }}
          value={mode}
          options={
            [
              { value: "username", label: "On SpentOwl" },
              { value: "name", label: "By name" },
            ] as const
          }
          onChange={(v) => {
            setMode(v as "username" | "name");
            setTried(false);
          }}
        />
      ) : null}

      {mode === "username" ? (
        <FindPerson {...state} />
      ) : (
        <>
          <ManualPerson {...state} />
          {canTag ? (
            <>
              <SectionLabel>TAG ON SPENTOWL</SectionLabel>
              <FindPerson {...state} />
            </>
          ) : null}
        </>
      )}
    </SheetScrollView>
  );
}
