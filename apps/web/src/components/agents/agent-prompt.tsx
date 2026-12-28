import { type AgentEntry, agentPrompt } from "$/lib/utils/agents";
import { Copy } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

export async function copyForAgent(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Copied");
  } catch {
    toast.error("Couldn't copy. Select the text and copy it yourself.");
  }
}

export function AgentPrompt({ entry }: { entry: AgentEntry }) {
  const text = agentPrompt(window.location.origin, entry);
  return (
    <div className="space-y-3">
      <p className="max-h-56 overflow-y-auto rounded-xl bg-muted p-4 text-sm break-words whitespace-pre-wrap select-all">
        {text}
      </p>
      <Button size="lg" className="w-full" onClick={() => copyForAgent(text)}>
        <Copy /> Copy prompt
      </Button>
    </div>
  );
}
