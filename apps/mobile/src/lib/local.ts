/**
 * The account-free mode: everything lives on this phone, in the kv store, and
 * nothing is sent anywhere. The hooks in `queries.ts` / `manage.ts` answer
 * from here instead of the API, in exactly the API's shapes, so every
 * screen works the same. Signing up or in later moves it all into the
 * account (`lib/upgrade.ts`).
 *
 * - `local/store.ts`: the persisted store, seeding and wiping, defaults
 * - `local/reads.ts`: `localApi`, the API's GETs answered from the store
 * - `local/writes.ts`: `localWrite`, its writes with the server's rules
 */
export { type LocalTxnFilters, localApi } from "./local/reads";
export {
  defaultAccountId,
  defaultBookId,
  type LocalAccount,
  type LocalBook,
  type LocalBudget,
  type LocalCategory,
  type LocalTxn,
  localReady,
  seedLocal,
  todayYmd,
  useLocal,
  wipeLocal,
} from "./local/store";
export { localWrite } from "./local/writes";
