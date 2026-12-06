# API + web refactor plan

Goal: every module has the same shape (see "Module shape" in `apps/api/CLAUDE.md`), every hot read is a prepared statement, and the code explains itself.

## Rule while the iOS build is in review

No route, request or response shape changes. Same paths, same `{ success, message, data }` bodies, same status codes. Verify each module with curl against the old behaviour before moving on.

## Done

- Schema: `snakeCase.table`, column-name strings removed, one table per file (generated DDL identical before/after).
- `db/relations.ts` (relations v2, from the real foreign keys), `db` built with `relations`, typed `TX` / `Executor`.
- `AppError` + global `errorHandler`, `unique()` for 23505.
- Pilot: categories (validations, service with prepared queries, thin controller).
- Batch 1: books, accounts + transfers, budgets, goals, events. Old function exports (`resolveAccountId`, `countedBookCond`, …) are now `accountService.*` / `bookService.*`.
- `jit: true` on `db` (compiled row mappers).
- Batch 2: transactions. `ownedCategory` → `categoryService.ofType`, `ownedEventId` → `eventService.resolve`; one shared `isUniqueViolation` (`lib/errors.ts`); delete + "skipped" pref for a tagged copy run in one transaction. Summary `days` now ordered by date and categories tie-break on id (both were unordered before). 51-call scenario identical with day order normalised.
- Batch 3: reports (`reportService`), recurring rule CRUD (`recurring-rule-service.ts`; `recurring-service.ts` stays the scheduler, `recurring-share-service.ts` imports it so CRUD can't live there), reminders CRUD + upcoming on `reminderService`, inbox on `notification-service.ts`. Calendar days ordered by date, summary categories tie-break on id. 73-call scenario identical.
- Batch 4: splits. The 1.5k-line controller is now people / split-groups / splits / settlements controllers over `people-service`, `split-group-service`, `split-service` (CRUD, hydrate, `computeShares`, `syncOwnShare`), `split-balance-service` (balances), `split-tagging-service` (tagged copies, category matching, `/splits/shared`, decisions, blocking) and `settlement-service`. Callers in chat, person shares, shared recurring and the seed updated. Two-user 80-call scenario identical except one bug fix: deleting a person with payments now returns the intended 409 (a RESTRICT foreign key raises 23001, which `isFkViolation` didn't catch, so it was a 500).
- Batch 5: shares + person shares (`shareService` / `personShareService`, owner and public routes; the link primitives — token, unlock cookie, `lookupFrom`, claim/unlock limits, `insertWithToken` — are shared exports of `share-service.ts`), chat (`chatService` class at the end of `chat-service.ts` for the routes; the plain functions stay the card-posting building blocks), disputes (`split-dispute-service.ts`), `attachmentService` (old function exports → methods: `byTransaction`, `keysOf`, `sweepOrphans`, `startSweep`), `receiptService` (the `ReceiptScan` type the iPhone app imports is still exported). Validations in share-, person-share-, chat-, attachment-, receipt-validations.ts. `AppError` gains 415/502/503. Public book page: month categories with equal amounts now tie-break on category id (was random). 156-call scenario (owner + public pages with cookies, claims, chat, disputes, uploads on local storage) identical with that tie normalised; all 39 parameterless GETs identical.
- Batch 6: `authService` (sign-up, login, passkey login, reset; the controller issues the session with `signIn`), `profileService`, `pushDeviceService` (its own file: `deliver` lives in reminder-service, which imports push-service), `adminService` (the console; `#can` / `#target` throw instead of returning a denial), `systemConfigService.save`, passkey routes on `passkeyService` (`PasskeyError` is internal now: 403 on login, 400 when adding). `UpdateUserConfigSchema` / `UpdateSystemConfigSchema` moved to `profile-` / `system-config-validations.ts` (docs and schema comments point there). Fix: `PATCH /profile` with only the unchanged username was a 500 ("No values to set"); it now returns the profile. 166-call scenario (OTP sign-up, rate limits, native token, reset, profile/config/blocks, push with throwaway VAPID keys, system config, the console as master and as a limited admin, master transfer, self-delete) identical apart from that fix; batch 5 scenario and every parameterless GET re-checked.

Verification for every batch: snapshot `finance_tracker`, restore into a scratch DB per run, run a scripted scenario of every route (reads, writes, error paths) before and after, and diff (timestamps masked). Batch 1: 86 calls, identical; all 39 parameterless GETs identical with `jit` on vs off.

Rules settled so far: `db.query` for one table or nested results; a prepared `select … innerJoin` for flat 1:1 lists on hot paths (cheaper than RQB's lateral JSON joins); per-row sums stay correlated subqueries; a query with an optional filter gets one prepared variant per shape.

## Phase 1: API modules (no contract changes)

Order: smallest and hottest first, so the pattern settles before the big ones.

1. ~~books, accounts + transfers, budgets, goals, events~~
2. ~~transactions~~ (filtered listing stays built per call: too many filter shapes to prepare; get / clientId lookups are prepared)
3. ~~reports, recurring, reminders + notifications~~
4. ~~splits~~; shared recurring (`recurring-share-service.ts`, still plain functions)
5. ~~shares + person shares (public), chat, attachments, receipts~~
6. ~~auth, profile, passkeys, push, admin, system config~~

Per module: move every db call out of the controller, drop the local `isUniqueViolation` copies, replace `db.select().from().leftJoin()` reads with `db.query` + `with` where the result is nested, keep correlated-subquery sums (balances) as `sql` extras, `EXPLAIN ANALYZE` the hot reads and add an index only when a plan shows a seq scan.

Caching: keep the in-process pattern (`userCacheService`). Candidates: categories / accounts / books lists per user (small, read on every screen), invalidated on write in the same service.

Schema follow-ups (index only, safe under `db:push`): `budgets.category_id` has no index of its own (rule: every FK has one).

## Phase 2: after the iOS build is approved (contract can change)

- Return only the columns a screen uses (e.g. category create/patch drop `userId`, `createdAt`).
- Split heavy endpoints into smaller routes where a screen needs only part (dashboard, split detail).
- Unify error bodies for validation (Elysia's long body → `fail()`), once both clients read only `message`.
- Bump the iOS/Android clients in the same release.

## Phase 3: web

- `src/_definitions/<module>.z.ts`: zod copies of `lib/validations/<module>-validations.ts`, same names and limits; forms and `validateSearch` use them.
- Per-module query hooks (one file per module: keys, queries, mutations) instead of inline `useQuery` calls.
- Revisit route code-splitting, preloading and bundle size once the API contract is final.
