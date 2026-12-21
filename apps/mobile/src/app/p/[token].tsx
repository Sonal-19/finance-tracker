import { useLocalSearchParams } from "expo-router";

import { LinkFrame } from "@/components/link-page/common";
import { SharedWithPerson } from "@/components/link-page/person";
import { usePublicPerson, useUnlockPerson } from "@/lib/public-links";

/** A person link (`https://spentowl.com/p/<token>`) opened in the app. */
export default function PersonLinkScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const query = usePublicPerson(token);
  const unlock = useUnlockPerson(token);
  return (
    <LinkFrame
      title="Shared expenses"
      query={query}
      onUnlock={unlock.mutateAsync}
    >
      {(data) => <SharedWithPerson token={token} data={data} />}
    </LinkFrame>
  );
}
