import { useEffect, useRef } from "react";

import { pushBackHandler } from "@/lib/back-stack";

export function useBackToClose(open: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    return pushBackHandler(() => onCloseRef.current());
  }, [open]);
}
