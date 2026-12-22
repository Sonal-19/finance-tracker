import { formatDistanceToNow } from "date-fns";

import { SectionCard } from "@/components/app/section-card";
import {
  ProviderLogo,
  useSocialProviders,
} from "@/components/auth/social-buttons";
import { confirm } from "@/components/common/confirm-dialog";
import { Spinner } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import {
  PROVIDER_NAMES,
  type SocialProvider,
  useSocialAccounts,
  useStartSocial,
  useUnlinkSocial,
} from "@/hooks/use-social";

/** Settings section: link and unlink Apple and Google. */
export function ConnectedAccountsCard() {
  const { data: links, isLoading } = useSocialAccounts();
  const offered = useSocialProviders();
  const start = useStartSocial();
  const unlink = useUnlinkSocial();

  // One turned off by the admin stays listed while it's linked.
  const shown = [
    ...offered,
    ...(links ?? []).map((l) => l.provider).filter((p) => !offered.includes(p)),
  ];
  if (!isLoading && !shown.length) return null;

  const onUnlink = async (provider: SocialProvider) => {
    const name = PROVIDER_NAMES[provider];
    const yes = await confirm({
      title: `Unlink ${name}?`,
      description: `You won't be able to sign in with ${name} until you link it again.`,
      confirmText: "Unlink",
      destructive: true,
    });
    if (yes) unlink.mutate(provider);
  };

  return (
    <SectionCard title="Connected accounts">
      <p className="mb-3 text-sm text-muted-foreground">
        Link Apple or Google to sign in with one tap.
      </p>
      {isLoading ? (
        <Spinner />
      ) : (
        <ul className="divide-y rounded-xl border">
          {shown.map((provider) => {
            const link = links?.find((l) => l.provider === provider);
            return (
              <li
                key={provider}
                className="flex items-center gap-3 px-3 py-2.5"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-foreground">
                  <ProviderLogo provider={provider} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {PROVIDER_NAMES[provider]}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {link
                      ? `${link.email ?? "Linked"} · linked ${formatDistanceToNow(new Date(link.createdAt), { addSuffix: true })}`
                      : "Not linked"}
                  </p>
                </div>
                {link ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={unlink.isPending}
                    onClick={() => onUnlink(provider)}
                  >
                    Unlink
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={start.isPending}
                    onClick={() => start.mutate({ provider, intent: "link" })}
                  >
                    Link
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
