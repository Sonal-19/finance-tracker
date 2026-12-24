import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";

import {
  Footnote,
  OptionalDateRow,
  SwitchRow,
  TextRow,
} from "@/components/form-rows";
import { LinkReady } from "@/components/share/link-ready";
import { SheetScrollView } from "@/components/sheet-scroll";
import { Card, SectionLabel, SheetHeader, ui } from "@/components/ui";
import {
  copyLink,
  type PersonLink,
  personLinkUrl,
  UPI_ID,
  usePersonLinks,
  useSavePersonLink,
} from "@/lib/links";
import { useSaveGuard } from "@/lib/save-guard";
import { usePeople } from "@/lib/split";
import { useColors } from "@/lib/theme";
import { toYmd } from "@/lib/ymd";

/**
 * New / edit a person's public link (`/p/<token>`): every bill and payment
 * between you, a running balance and your UPI QR for what they owe. A new
 * link is copied when it's made and the sheet offers to send it.
 */
export default function PersonLinkSheet() {
  const c = useColors();
  const p = useLocalSearchParams<{ personId: string; id?: string }>();
  const personId = Number(p.personId);
  const id = Number(p.id) || 0;
  const person = usePeople().data?.find((x) => x.id === personId);
  const links = usePersonLinks().data ?? [];
  const editing = links.find((l) => l.id === id);
  const last = links.find((l) => l.upiId);
  const save = useSavePersonLink();

  const [message, setMessage] = useState("");
  const [expiresOn, setExpires] = useState("");
  const [password, setPassword] = useState("");
  const [removePassword, setRemovePassword] = useState(false);
  const [upiId, setUpi] = useState("");
  const [payeeName, setPayee] = useState("");
  const [others, setOthers] = useState(true);
  // Filled once, during render (not in an effect), when the data is in.
  const [filled, setFilled] = useState(false);
  if (!filled && !(id && !editing)) {
    setFilled(true);
    if (!editing) {
      setUpi(last?.upiId ?? "");
      setPayee(last?.payeeName ?? "");
    } else {
      setMessage(editing.message ?? "");
      setExpires(editing.expiresOn ?? "");
      setUpi(editing.upiId ?? "");
      setPayee(editing.payeeName ?? "");
      setOthers(editing.participants === "shown");
    }
  }

  const upi = upiId.trim();
  const upiOk = !upi || UPI_ID.test(upi);
  const passwordOk = !password || password.length >= 4;
  const hasPassword = editing?.protection === "password";
  const [made, setMade] = useState<Pick<
    PersonLink,
    "token" | "message" | "upiId" | "payeeName"
  > | null>(null);
  const guard = useSaveGuard();
  const missing = !passwordOk
    ? guard.need("password", "At least 4 characters")
    : !upiOk
      ? guard.need("upi", "Check the UPI ID")
      : null;

  const submit = () => {
    if (!(personId > 0) || !guard.ok(missing)) return;
    save.mutate(
      {
        id: id || undefined,
        personId,
        message: message.trim() || null,
        expiresOn: expiresOn || null,
        upiId: upi || null,
        payeeName: payeeName.trim() || null,
        participants: others ? "shown" : "hidden",
        ...(password ? { password } : removePassword ? { password: null } : {}),
      },
      {
        onSuccess: (row) => {
          if (id || !row) return router.back();
          // A new one: the sheet turns into ways to send it.
          copyLink(personLinkUrl(row.token));
          setMade(row);
        },
      },
    );
  };

  if (made)
    return (
      <SheetScrollView
        style={{ backgroundColor: c.background }}
        contentContainerStyle={ui.sheet}
        contentInsetAdjustmentBehavior="automatic"
      >
        <SheetHeader title="Share link" />
        <LinkReady made link={{ ...made, url: personLinkUrl(made.token) }} />
      </SheetScrollView>
    );

  return (
    <SheetScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={ui.sheet}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      contentInsetAdjustmentBehavior="automatic"
    >
      <SheetHeader
        title={id ? "Edit link" : "Share with link"}
        saving={save.isPending}
        onSave={submit}
      />
      <Footnote>
        {person ? person.name : "They"} can open it without an account and see
        every bill and payment between you. They can't change anything.
        {id ? "" : " You can send it as soon as you save."}
      </Footnote>

      {editing ? (
        <LinkReady link={{ ...editing, url: personLinkUrl(editing.token) }} />
      ) : null}

      <SectionLabel>PAGE</SectionLabel>
      <Card>
        <TextRow
          first
          label="Message"
          value={message}
          onChangeText={setMessage}
          placeholder="Optional"
          maxLength={300}
        />
        <SwitchRow
          label="Show others on each bill"
          detail="Off: they only see their own share."
          value={others}
          onChange={setOthers}
        />
      </Card>

      <SectionLabel>ACCESS</SectionLabel>
      <Card>
        <OptionalDateRow
          first
          label="Expires"
          value={expiresOn}
          min={toYmd(new Date())}
          onChange={setExpires}
        />
        <TextRow
          ref={guard.ref("password")}
          label={hasPassword ? "New password" : "Password"}
          value={password}
          onChangeText={setPassword}
          placeholder={hasPassword ? "Keep current" : "None"}
          secureTextEntry
          textContentType="newPassword"
          autoComplete="new-password"
          maxLength={64}
          editable={!removePassword}
          invalid={!passwordOk}
        />
        {hasPassword ? (
          <SwitchRow
            label="Remove the password"
            value={removePassword}
            onChange={(v) => {
              setRemovePassword(v);
              setPassword("");
            }}
          />
        ) : null}
      </Card>
      <Footnote error={!passwordOk}>
        {passwordOk
          ? "A password is asked once per device."
          : "At least 4 characters."}
      </Footnote>

      <SectionLabel>GET PAID</SectionLabel>
      <Card>
        <TextRow
          first
          ref={guard.ref("upi")}
          label="UPI ID"
          value={upiId}
          onChangeText={setUpi}
          placeholder="name@bank"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          invalid={!upiOk}
        />
        <TextRow
          label="Name on UPI"
          value={payeeName}
          onChangeText={setPayee}
          placeholder="Your name"
          maxLength={60}
        />
      </Card>
      <Footnote error={!upiOk}>
        {upiOk
          ? "Shown as a QR code to scan and an ID to copy, for what they owe you."
          : "That doesn't look like a UPI ID (name@bank)."}
      </Footnote>
    </SheetScrollView>
  );
}
