import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  FILE_ACCEPT,
  type FileOwner,
  openAgentFile,
  useAgentFiles,
  useAgentUpload,
} from "@/hooks/use-agent-files";
import { type AgentTxn, useAgentDeleteFile } from "@/hooks/use-agent-session";
import { onError, savedToast } from "@/lib/mutation-feedback";

const kb = (n: number) =>
  n >= 1_048_576
    ? `${(n / 1_048_576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`;

function FileList({
  title,
  owner,
  mayAdd,
  mayDelete,
}: {
  title: string;
  owner: FileOwner;
  mayAdd: boolean;
  mayDelete: boolean;
}) {
  const { data, error } = useAgentFiles(owner);
  const upload = useAgentUpload(owner);
  const { remove, asking } = useAgentDeleteFile();
  return (
    <section className="space-y-2" aria-label={title}>
      <h3 className="text-sm font-medium">{title}</h3>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}
      {data?.length === 0 && (
        <p className="text-sm text-muted-foreground">No files yet.</p>
      )}
      <ul className="divide-y text-sm">
        {data?.map((f) => (
          <li key={f.id} className="flex items-center gap-2 py-2">
            <span className="min-w-0 flex-1 truncate">
              {f.fileName}{" "}
              <span className="text-muted-foreground">
                {f.contentType === "application/pdf" ? "PDF" : "Image"},{" "}
                {kb(f.size)}
              </span>
            </span>
            <Button
              size="sm"
              variant="outline"
              aria-label={`View ${f.fileName}`}
              onClick={() => openAgentFile(f).catch(onError)}
            >
              View
            </Button>
            {mayDelete && (
              <Button
                size="sm"
                variant="outline"
                aria-label={`Remove ${f.fileName}`}
                disabled={remove.isPending}
                onClick={() =>
                  remove.mutate(f.id, {
                    onSuccess: () => savedToast("File removed"),
                    onError,
                  })
                }
              >
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>
      {asking && (
        <p role="status" className="rounded-xl bg-accent p-3 text-sm">
          The user was asked to allow removing this file. Keep this page open.
        </p>
      )}
      {mayAdd && (
        <label className="block text-sm">
          <span className="mb-1 block text-muted-foreground">
            Add a file: image or PDF, up to 10 MB, 5 files at most.
          </span>
          <input
            type="file"
            accept={FILE_ACCEPT}
            aria-label={`Upload to ${title}`}
            disabled={upload.isPending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file)
                upload.mutate(file, {
                  onSuccess: () => savedToast("File attached"),
                  onError,
                });
            }}
          />
        </label>
      )}
    </section>
  );
}

export function TransactionFiles({
  txn,
  mayAdd,
  mayDelete,
  onClose,
}: {
  txn: AgentTxn;
  mayAdd: boolean;
  mayDelete: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Files on transaction {txn.id}</DialogTitle>
        </DialogHeader>
        <FileList
          title="Transaction files"
          owner={{ transactionId: txn.id }}
          mayAdd={mayAdd}
          mayDelete={mayDelete}
        />
        {txn.splitId !== null && (
          <FileList
            title={`Split ${txn.splitId} files`}
            owner={{ splitId: txn.splitId }}
            mayAdd={mayAdd}
            mayDelete={mayDelete}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
