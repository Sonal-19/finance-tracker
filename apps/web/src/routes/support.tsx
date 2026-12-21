import { createFileRoute, Link } from "@tanstack/react-router";

import { LegalPage, SUPPORT_EMAIL } from "@/components/landing/legal-page";

export const Route = createFileRoute("/support")({
  component: Support,
});

function Support() {
  return (
    <LegalPage title="Help & support">
      <p>
        Something not working, or an idea? Email{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> and mention your
        username and the app version (iPhone or Android app: Settings → bottom
        of the page).
      </p>

      <h2>Common questions</h2>
      <p>
        <strong>Does it work offline?</strong> Yes. New entries are saved on the
        device and sent when you're back online.
      </p>
      <p>
        <strong>How do I add an entry without opening the app?</strong> Use the
        Quick Add widget, the Control Center buttons, or ask Siri "Log an
        expense in SpentOwl".
      </p>
      <p>
        <strong>Can I use the same account on the web?</strong> Yes, sign in at{" "}
        <Link to="/">spentowl.com</Link> with the same email or username.
      </p>
      <p>
        <strong>How do I delete my account?</strong> iPhone or Android app:
        Settings → Delete account. Web: Settings. It removes everything for
        good. Can't sign in? Email{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> from your
        account email and we'll delete it for you.
      </p>
      <p>
        Read the <Link to="/privacy">privacy policy</Link>.
      </p>
    </LegalPage>
  );
}
