import { type AvatarLook, useMyAvatar } from "@/hooks/use-avatar";
import { cn } from "@/lib/utils";

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export function FaceView({
  look,
  name,
  className,
}: {
  look: AvatarLook;
  name: string;
  className?: string;
}) {
  const box = cn(
    "grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-primary text-sm font-semibold text-primary-foreground [container-type:size]",
    className,
  );
  if (look.kind === "photo")
    return (
      <span className={box}>
        <img src={look.src} alt="" className="size-full object-cover" />
      </span>
    );
  if (look.kind === "emoji")
    return (
      <span
        className={box}
        style={look.bg ? { backgroundColor: look.bg } : undefined}
      >
        <span className="text-[56cqw] leading-none" aria-hidden>
          {look.emoji}
        </span>
      </span>
    );
  return <span className={box}>{initials(name) || "?"}</span>;
}

export function MeAvatar(props: { name: string; className?: string }) {
  const { look } = useMyAvatar();
  return <FaceView look={look} {...props} />;
}
