import { useState } from "react";

import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export type Disputable = { id: number; description: string; ownerName: string };

/** Says what's wrong with a bill someone added; its owner is told. */
export function DisputeSheet({
  split,
  onClose,
  onSubmit,
}: {
  split: Disputable | null;
  onClose: () => void;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [last, setLast] = useState(split);
  if (split !== last) {
    setLast(split);
    setReason("");
  }
  return (
    <ResponsiveSheet
      open={!!split}
      onOpenChange={(o) => !o && onClose()}
      title="Dispute this bill"
      description={
        split
          ? `${split.ownerName} will see this on “${split.description}” and can fix the bill or resolve it.`
          : undefined
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (reason.trim().length >= 2) onSubmit(reason.trim());
        }}
      >
        <Textarea
          autoFocus
          rows={3}
          maxLength={500}
          placeholder="What's wrong? e.g. I only had the starter"
          aria-label="Reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <Button
          type="submit"
          className="w-full"
          disabled={reason.trim().length < 2}
        >
          Send dispute
        </Button>
      </form>
    </ResponsiveSheet>
  );
}
