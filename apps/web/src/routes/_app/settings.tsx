import { createFileRoute } from "@tanstack/react-router";
import { LogOut } from "lucide-react";

import { SectionCard } from "@/components/app/section-card";
import { useSignOut } from "@/components/app/user-menu";
import { PageHeader } from "@/components/common/page-header";
import { AppearanceCard } from "@/components/settings/appearance-card";
import { AvatarCard } from "@/components/settings/avatar-card";
import { ConnectedAccountsCard } from "@/components/settings/connected-accounts-card";
import { PasskeysCard } from "@/components/settings/passkeys-card";
import {
  AppCard,
  ChatPrivacyCard,
  DashboardCard,
  GesturesCard,
} from "@/components/settings/preference-cards";
import {
  ProfileCard,
  UpiCard,
  UsernameCard,
} from "@/components/settings/profile-cards";
import {
  DangerZoneCard,
  PasswordCard,
} from "@/components/settings/security-cards";
import { SharingCard } from "@/components/settings/sharing-card";
import { ShortcutsCard } from "@/components/settings/shortcuts-card";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_app/settings")({
  component: SettingsPage,
});

/** Settings: each section is its own card in components/settings/. */
function SettingsPage() {
  const signOut = useSignOut();
  return (
    <div className="max-w-2xl space-y-5">
      <PageHeader
        title="Settings"
        description="Your profile, security and preferences."
      />
      <ProfileCard />
      <AvatarCard />
      <UsernameCard />
      <UpiCard />
      <ChatPrivacyCard />
      <AppearanceCard />
      <DashboardCard />
      <GesturesCard />
      <SharingCard />
      <ShortcutsCard />
      <AppCard />
      <ConnectedAccountsCard />
      <PasskeysCard />
      <PasswordCard />
      <SectionCard title="Session">
        <Button
          variant="outline"
          className="w-full sm:w-auto"
          onClick={signOut}
        >
          <LogOut /> Log out
        </Button>
      </SectionCard>
      <DangerZoneCard />
    </div>
  );
}
