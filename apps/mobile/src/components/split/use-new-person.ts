import { router, useLocalSearchParams } from "expo-router";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import type { TextInput } from "react-native";

import { haptic } from "@/lib/haptics";
import { handBack, idOf } from "@/lib/pick-return";
import { useRipple } from "@/lib/press";
import {
  type FoundUser,
  type Relation,
  usePeople,
  useSavePerson,
  useTagPerson,
} from "@/lib/split";
import type { SplitMode } from "@/lib/split-answers";
import { useColors } from "@/lib/theme";

export function useNewPerson() {
  const c = useColors();
  const ripple = useRipple();
  const p = useLocalSearchParams<{ id?: string; pick?: string }>();
  const id = Number(p.id) || 0;
  const existing = usePeople().data?.find((p) => p.id === id);
  const save = useSavePerson();
  const tagPerson = useTagPerson();

  const [mode, setMode] = useState<"username" | "name">(
    id ? "name" : "username",
  );
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [relation, setRelation] = useState<Relation>("friend");
  const filled = useRef(false);
  const [tried, setTried] = useState(false);
  const [picked, setPicked] = useState<FoundUser | null>(null);
  const [splitMode, setSplitMode] = useState<SplitMode | null>(null);
  const usernameRef = useRef<ComponentRef<typeof TextInput>>(null);
  const nameRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (!existing || filled.current) return;
    filled.current = true;
    setName(existing.name);
    setPhone(existing.phone ?? "");
    setRelation(existing.relation);
    setSplitMode(existing.splitMode);
  }, [existing]);

  const saving = save.isPending || tagPerson.isPending;
  const usernameOk = /^@?[a-zA-Z0-9_]{3,20}$/.test(username.trim());
  const canTag = !!existing && !existing.linkedUserId;
  const typed = username.trim();
  const exact = usernameOk && (!id || typed.startsWith("@"));
  const nameError = name.trim() ? null : "Add their name";
  const usernameError =
    picked || exact || (id && !typed)
      ? null
      : typed
        ? "Pick them from the list, or type their exact @username"
        : "Search for them, or type their @username";
  const people = usePeople().data;
  const added = people?.some((x) => x.linkedUserId === picked?.id);
  const done = {
    onSuccess: (row: unknown) => {
      if (!id) handBack(p.pick, idOf(row));
      router.back();
    },
  };
  const submit = () => {
    if (saving) return;
    const badName = mode === "name" && nameError;
    if (badName || ((mode === "username" || canTag) && usernameError)) {
      haptic("warning");
      setTried(true);
      setTimeout(() => (badName ? nameRef : usernameRef).current?.focus(), 80);
      return;
    }
    const tag = () =>
      tagPerson.mutate(
        {
          id: id || undefined,
          username: picked?.username ?? typed,
          splitMode: splitMode ?? undefined,
        },
        done,
      );
    if (mode === "username") tag();
    else
      save.mutate(
        {
          id: id || undefined,
          name: name.trim(),
          phone: phone.trim() || null,
          relation,
          splitMode:
            existing?.linkedUserId && splitMode ? splitMode : undefined,
        },
        canTag && (picked || typed) ? { onSuccess: tag } : done,
      );
  };
  return {
    c,
    ripple,
    id,
    existing,
    mode,
    setMode,
    username,
    setUsername,
    name,
    setName,
    phone,
    setPhone,
    relation,
    setRelation,
    tried,
    setTried,
    picked,
    setPicked,
    splitMode,
    setSplitMode,
    usernameRef,
    nameRef,
    saving,
    usernameOk,
    canTag,
    nameError,
    usernameError,
    people,
    added,
    submit,
  };
}

export type NewPersonState = ReturnType<typeof useNewPerson>;
