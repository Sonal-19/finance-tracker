import { Alert } from "react-native";

import { NativeButton } from "@/components/native/button";
import { ProviderLogo } from "@/components/social-buttons";
import {
  PROVIDER_NAMES,
  type SocialProvider,
  useSocialAccounts,
  useSocialProviders,
} from "@/lib/social";
import { useColors } from "@/lib/theme";

import { Row, Section } from "./row";

/** Link and unlink Apple and Google (account only). */
export function SocialSection() {
  const c = useColors();
  const offered = useSocialProviders();
  const { links, link, unlink } = useSocialAccounts();
  // One the server turned off stays listed while it's linked.
  const shown = [
    ...offered,
    ...(links.data ?? [])
      .map((l) => l.provider)
      .filter((p) => !offered.includes(p)),
  ];
  if (!links.data || !shown.length) return null;

  const askUnlink = (provider: SocialProvider) => {
    const name = PROVIDER_NAMES[provider];
    Alert.alert(
      `Unlink ${name}?`,
      `You won't be able to sign in with ${name} until you link it again.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Unlink",
          style: "destructive",
          onPress: () => unlink.mutate(provider),
        },
      ],
    );
  };

  return (
    <Section title="CONNECTED ACCOUNTS" custom>
      {shown.map((provider, i) => {
        const linked = links.data?.find((l) => l.provider === provider);
        const busy =
          (link.isPending && link.variables === provider) ||
          (unlink.isPending && unlink.variables === provider);
        return (
          <Row
            key={provider}
            first={i === 0}
            icon={
              <ProviderLogo
                provider={provider}
                size={22}
                color={c.foreground}
              />
            }
            title={PROVIDER_NAMES[provider]}
            subtitle={
              linked ? (linked.email ?? "Linked") : "Sign in with one tap"
            }
            right={
              <NativeButton
                label={linked ? "Unlink" : "Link"}
                size="small"
                variant="glass"
                busy={busy}
                disabled={!busy && (link.isPending || unlink.isPending)}
                onPress={() =>
                  linked ? askUnlink(provider) : link.mutate(provider)
                }
              />
            }
          />
        );
      })}
    </Section>
  );
}
