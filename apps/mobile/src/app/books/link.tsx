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
  type BookLink,
  bookLinkUrl,
  copyLink,
  UPI_ID,
  useBookLinks,
  useSaveBookLink,
} from "@/lib/links";
import { useBooks } from "@/lib/manage";
import { useSaveGuard } from "@/lib/save-guard";
import { useColors } from "@/lib/theme";
import { toYmd } from "@/lib/ymd";

const today = () => toYmd(new Date());

/**
 * New / edit a book's public link (`/s/<token>`): title, message, which
 * dates, expiry, password, UPI QR and attached bills. A new link is copied
 * when it's made and the sheet offers to send it.
 */
export default function BookLinkSheet() {
  const c = useColors();
  const p = useLocalSearchParams<{ bookId: string; id?: string }>();
  const bookId = Number(p.bookId);
  const id = Number(p.id) || 0;
  const book = useBooks().data?.find((b) => b.id === bookId);
  const links = useBookLinks().data ?? [];
  const editing = links.find((l) => l.id === id);
  // A new link starts with the UPI details of the latest one.
  const last = links.find((l) => l.upiId);
  const save = useSaveBookLink();

  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [fromDate, setFrom] = useState("");
  const [toDate, setTo] = useState("");
  const [expiresOn, setExpires] = useState("");
  const [password, setPassword] = useState("");
  const [removePassword, setRemovePassword] = useState(false);
  const [upiId, setUpi] = useState("");
  const [payeeName, setPayee] = useState("");
  const [showFiles, setShowFiles] = useState(false);
  // Filled once, during render (not in an effect), when the data is in.
  const [filled, setFilled] = useState(false);
  if (!filled && !(id && !editing)) {
    setFilled(true);
    if (!editing) {
      setUpi(last?.upiId ?? "");
      setPayee(last?.payeeName ?? "");
    } else {
      setTitle(editing.title ?? "");
      setMessage(editing.message ?? "");
      setFrom(editing.fromDate ?? "");
      setTo(editing.toDate ?? "");
      setExpires(editing.expiresOn ?? "");
      setUpi(editing.upiId ?? "");
      setPayee(editing.payeeName ?? "");
      setShowFiles(editing.attachments === "shown");
    }
  }

  const upi = upiId.trim();
  const upiOk = !upi || UPI_ID.test(upi);
  const periodOk = !fromDate || !toDate || toDate >= fromDate;
  const passwordOk = !password || password.length >= 4;
  const hasPassword = editing?.protection === "password";
  const [made, setMade] = useState<Pick<
    BookLink,
    "token" | "message" | "upiId" | "payeeName"
  > | null>(null);
  const guard = useSaveGuard();
  const missing = !periodOk
    ? guard.need("period", "The period ends before it starts", () => {})
    : !passwordOk
      ? guard.need("password", "At least 4 characters")
      : !upiOk
        ? guard.need("upi", "Check the UPI ID")
        : null;

  const submit = () => {
    if (!(bookId > 0) || !guard.ok(missing)) return;
    save.mutate(
      {
        id: id || undefined,
        bookId,
        title: title.trim() || null,
        message: message.trim() || null,
        fromDate: fromDate || null,
        toDate: toDate || null,
        expiresOn: expiresOn || null,
        upiId: upi || null,
        payeeName: payeeName.trim() || null,
        attachments: showFiles ? "shown" : "hidden",
        ...(password ? { password } : removePassword ? { password: null } : {}),
      },
      {
        onSuccess: (row) => {
          if (id || !row) return router.back();
          // A new one: the sheet turns into ways to send it.
          copyLink(bookLinkUrl(row.token));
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
        <LinkReady made link={{ ...made, url: bookLinkUrl(made.token) }} />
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
        title={id ? "Edit link" : "Share book"}
        saving={save.isPending}
        onSave={submit}
      />
      <Footnote>
        Anyone with the link can see the entries in{" "}
        {book ? book.name : "this book"}, but can't change anything.
        {id ? "" : " You can send it as soon as you save."}
      </Footnote>

      {editing ? (
        <LinkReady link={{ ...editing, url: bookLinkUrl(editing.token) }} />
      ) : null}

      <SectionLabel>PAGE</SectionLabel>
      <Card>
        <TextRow
          first
          label="Title"
          value={title}
          onChangeText={setTitle}
          placeholder={book?.name ?? "Book name"}
          maxLength={80}
        />
        <TextRow
          label="Message"
          value={message}
          onChangeText={setMessage}
          placeholder="Optional"
          maxLength={300}
        />
      </Card>

      <SectionLabel>ENTRIES</SectionLabel>
      <Card>
        <OptionalDateRow
          first
          label="From"
          value={fromDate}
          max={toDate || today()}
          onChange={setFrom}
        />
        <OptionalDateRow
          label="To"
          value={toDate}
          min={fromDate || undefined}
          onChange={setTo}
        />
        <SwitchRow
          label="Show attached bills"
          detail="Photo previews and PDFs of each entry."
          value={showFiles}
          onChange={setShowFiles}
        />
      </Card>
      <Footnote error={!periodOk}>
        {periodOk
          ? "Leave both off to share the whole book. Payments received after the end date still count."
          : "The end date is before the start date."}
      </Footnote>

      <SectionLabel>ACCESS</SectionLabel>
      <Card>
        <OptionalDateRow
          first
          label="Expires"
          value={expiresOn}
          min={today()}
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
        {!passwordOk
          ? "At least 4 characters."
          : "A password is asked once per device. Without an expiry the link works until you delete it."}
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
          ? "Shown as a QR code to scan and an ID to copy, for what's still due."
          : "That doesn't look like a UPI ID (name@bank)."}
      </Footnote>
    </SheetScrollView>
  );
}
