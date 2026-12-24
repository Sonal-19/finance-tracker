import { MeAvatar } from "@/components/avatar/me-avatar";
import { useAuth } from "@/hooks/use-auth";
import { usePeople } from "@/hooks/use-splits";

import { PersonAvatar } from "./split-common";

export function PersonFace({
  personId,
  name,
  me,
  className,
}: {
  personId: number | null | undefined;
  name: string;
  me?: boolean;
  className?: string;
}) {
  const people = usePeople().data;
  const { user } = useAuth();
  if (me || personId == null)
    return <MeAvatar name={user?.name ?? name} className={className} />;
  const p = people?.find((x) => x.id === personId);
  return (
    <PersonAvatar
      name={name}
      id={personId}
      face={p?.avatar}
      userId={p?.linkedUserId}
      className={className}
    />
  );
}
