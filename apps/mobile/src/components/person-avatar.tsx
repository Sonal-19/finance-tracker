import { MeAvatar } from "@/components/avatar";
import { Avatar } from "@/components/ui";
import { usePeople } from "@/lib/split";

/**
 * A person's avatar by id: their own photo or emoji when they're on
 * SpentOwl and set one (from the people list, already cached), else
 * initials. `me` draws the user's own.
 */
export function PersonAvatar(props: {
  personId?: number | null;
  name: string;
  linked?: boolean;
  size?: number;
  me?: boolean;
}) {
  const people = usePeople().data;
  if (props.me) return <MeAvatar size={props.size ?? 36} />;
  const p = props.personId
    ? people?.find((x) => x.id === props.personId)
    : undefined;
  return (
    <Avatar
      name={props.name}
      linked={props.linked ?? !!p?.linkedUserId}
      size={props.size}
      face={p?.avatar}
      userId={p?.linkedUserId}
    />
  );
}
