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
  const missing =
    mode === "username"
      ? picked || usernameOk
        ? null
        : username.trim()
          ? "Pick them from the list, or type their exact @username"
          : "Search for them, or type their @username"
      : name.trim()
        ? null
        : "Add their name";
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
    if (missing) {
      haptic("warning");
      setTried(true);
      setTimeout(
        () => (mode === "username" ? usernameRef : nameRef).current?.focus(),
        80,
      );
      return;
    }
    if (mode === "username")
      tagPerson.mutate(
        {
          username: picked?.username ?? username.trim(),
          splitMode: splitMode ?? undefined,
        },
        done,
      );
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
        done,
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
    missing,
    people,
    added,
    submit,
  };
}

export type NewPersonState = ReturnType<typeof useNewPerson>;
