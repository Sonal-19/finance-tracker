import { Button } from "@/components/ui/button";
import { type AgentTxn, useAgentDeleteTxn } from "@/hooks/use-agent-session";
import { onError, savedToast } from "@/lib/mutation-feedback";

export function RowActions({
  txn,
  canEdit,
  mayDelete,
  remove,
  onFiles,
  onEdit,
}: {
  txn: AgentTxn;
  canEdit: boolean;
  mayDelete: boolean;
  remove: ReturnType<typeof useAgentDeleteTxn>["remove"];
  onFiles: () => void;
  onEdit: () => void;
}) {
  return (
    <td className="space-x-2 py-2 pl-3 text-right whitespace-nowrap">
      <Button
        size="sm"
        variant="outline"
        aria-label={`Files of transaction ${txn.id}`}
        onClick={onFiles}
      >
        Files ({txn.attachmentCount})
      </Button>
      {canEdit && (
        <Button
          size="sm"
          variant="outline"
          aria-label={`Edit transaction ${txn.id}`}
          onClick={onEdit}
        >
          Edit
        </Button>
      )}
      {mayDelete && (
        <Button
          size="sm"
          variant="outline"
          aria-label={`Delete transaction ${txn.id}`}
          disabled={remove.isPending}
          onClick={() =>
            remove.mutate(txn.id, {
              onSuccess: () => savedToast("Transaction deleted"),
              onError,
            })
          }
        >
          Delete
        </Button>
      )}
    </td>
  );
}
