import { toast } from "sonner";

import { personShareUrl } from "@/hooks/use-person-shares";

export async function copyPersonLink(token: string) {
  try {
    await navigator.clipboard.writeText(personShareUrl(token));
    toast.success("Link copied");
  } catch {
    toast.error(
      "Couldn't copy. Open the link and copy it from the address bar.",
    );
  }
}
