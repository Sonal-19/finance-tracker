import { useLocalSearchParams } from "expo-router";

import { SharedBook } from "@/components/link-page/book";
import { LinkFrame } from "@/components/link-page/common";
import { usePublicBook, useUnlockBook } from "@/lib/public-links";

/** A book link (`https://spentowl.com/s/<token>`) opened in the app. */
export default function BookLinkScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const query = usePublicBook(token);
  const unlock = useUnlockBook(token);
  const name = query.data && !query.data.locked ? query.data.book.name : "";
  return (
    <LinkFrame title={name} query={query} onUnlock={unlock.mutateAsync}>
      {(data) => <SharedBook token={token} data={data} />}
    </LinkFrame>
  );
}
