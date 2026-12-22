import { createFileRoute } from "@tanstack/react-router";

import { LegalPage, SUPPORT_EMAIL } from "@/components/landing/legal-page";

export const Route = createFileRoute("/privacy")({
  component: Privacy,
});

function Privacy() {
  return (
    <LegalPage title="Privacy policy" updated="22 December 2026">
      <p>
        SpentOwl is an expense tracker for the web and iPhone. This page says
        what we keep about you, why, and how to remove it. Short version: we
        keep what you type into the app so we can show it back to you; we don't
        sell it, show ads, or track you across other apps and websites.
      </p>

      <h2>What we keep</h2>
      <ul>
        <li>
          <strong>Your account:</strong> name, email address, username, a hashed
          password (if you set one), passkeys you add, the Apple or Google
          account you link (its ID and email address), and an optional UPI ID
          you choose to show to people you split with.
        </li>
        <li>
          <strong>What you record:</strong> transactions, transfers, payment
          methods, categories, books, budgets, recurring rules, reminders,
          splits, the people you split with (names only; they don't need an
          account), chat messages, and files you attach (receipts, PDFs).
        </li>
        <li>
          <strong>Sessions and devices:</strong> for each signed-in session, the
          IP address, browser or app version and device type, so you can see and
          sign out your sessions. Push notification tokens for devices where you
          turned notifications on.
        </li>
      </ul>
      <p>
        SpentOwl never reads your SMS, bank or card accounts. Amounts only come
        from what you enter or scan.
      </p>

      <h2>Who else sees it</h2>
      <ul>
        <li>
          <strong>People you choose:</strong> someone you tag on a split sees
          that split; chat partners see your messages and, if you allow it, your
          online status and read receipts; a share link shows exactly what you
          picked to whoever has the link (and password, if you set one).
        </li>
        <li>
          <strong>Service providers</strong>, only to run SpentOwl: our servers;
          Cloudflare R2 (private file storage for attachments); Google Document
          AI (a receipt photo you choose to scan is sent to read its text; it
          isn't stored there); Apple Push Notification service and Firebase
          Cloud Messaging (to deliver notifications); our email provider
          (sign-in codes); Apple and Google, if you choose to sign in with them
          (they learn that you use SpentOwl, nothing about your money). Currency
          rates are fetched from open.er-api.com and frankfurter.dev without any
          of your data.
        </li>
      </ul>
      <p>We don't sell or rent your data and don't use it for advertising.</p>

      <h2>On your device</h2>
      <p>
        The app keeps a copy of your recent data on the device so it opens fast
        and works offline, and the iPhone widgets read a small summary. Signing
        out removes it. Your sign-in token is kept in the iOS Keychain.
      </p>

      <h2>Security</h2>
      <p>
        Everything travels over HTTPS. Attachments are in a private bucket and
        only reachable through short-lived signed links after we check it's you.
        Passwords are hashed, never stored as typed.
      </p>

      <h2>Keeping and deleting</h2>
      <p>
        We keep your data while you have an account. You can delete your account
        at any time in the app (Settings → Delete account) or on the web
        (Settings). That deletes your entries, attachments and settings for
        good. Records other people made about shared bills stay in their own
        accounts. Notifications are kept for 90 days.
      </p>

      <h2>Children</h2>
      <p>SpentOwl isn't meant for children under 13.</p>

      <h2>Changes and contact</h2>
      <p>
        If this policy changes, we'll update this page and the date above.
        Questions or requests:{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
      </p>
    </LegalPage>
  );
}
