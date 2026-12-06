import Elysia from "elysia";
import { receiptService } from "$/lib/services/receipt-service";
import { ok } from "$/lib/utils";
import { ScanReceiptSchema } from "$/lib/validations/receipt-validations";
import { protectedUser } from "$/pre-processor";

/** Reads a photo of a bill and suggests the transaction (nothing is saved:
 * the photo is attached through /attachments once the entry is). */
export const receiptsController = new Elysia({
  name: "receipts_controller",
  prefix: "/receipts",
})
  .use(protectedUser)
  .get("/config", ({ user }) => ok(receiptService.config(user)))
  .post(
    "/scan",
    async ({ user, body }) => {
      const scan = await receiptService.scan(user, body.file);
      return ok(
        scan,
        scan.words.length ? "Receipt read" : "No text found in that photo",
      );
    },
    { body: ScanReceiptSchema },
  );
