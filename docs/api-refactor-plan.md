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

## Phase 2: API contract (deferred until the iOS build is approved)

Not started on purpose: every item changes what the API returns, and the iOS build in review reads today's shapes. Do it in one release with the iOS/Android clients bumped, and the web's `_definitions` updated in the same change.

- Return only the columns a screen uses (e.g. category create/patch drop `userId`, `createdAt`; admin user detail; split detail).
- Split heavy endpoints into smaller routes where a screen needs only part (dashboard, split detail, person page).
- Unify error bodies for validation (Elysia's long 422 body → `fail()` with the first message), once both clients read only `message`.
- Drop fields kept only for old clients; revisit `transactions` `dayTotals` (an object whose key order isn't stable: return a sorted array).
- Bump the iOS/Android clients in the same release.

## Phase 3: web (now; no API changes)

Goal: every form is TanStack Form + Zod, no file is too big to read in one go, and shared state lives in Zustand stores with narrow selectors. The API contract stays as it is (phase 2 rule), so every screen must send exactly what it sends today.

### Rules

- **Forms**: `@tanstack/react-form` (1.33+, stable v1) through one `createFormHook` in `components/forms/app-form.tsx` (`useAppForm`, `withForm`, `withFieldGroup`). A real `<form noValidate>`, submit via `form.handleSubmit()`, `isSubmitting` instead of `busy` flags, mutations awaited in `onSubmit`. Field components read only their own field (`useFieldContext`), so typing never re-renders the page. Subscribe with `useSelector(form.store, …)` or `form.Subscribe`; never the deprecated `useStore` re-export or `field.getValue()`.
- **Zod**: `src/_definitions/<module>.z.ts` (Zod 4, Standard Schema straight into `validators`), mirroring `apps/api/src/lib/validations/<module>-validations.ts`: same names and limits, input-level (strings as typed) plus a `to<Module>Payload` that builds today's request body.
- **Lazy loading**: no barrel `index.ts` in `_definitions`; import `@/_definitions/<module>.z` directly. Zod and react-form may only be imported from code-split route files, `React.lazy` components and sheet bodies, never from `main.tsx`, `app-shell`, the header, nav or any store, so the first paint carries neither. Checked per batch by building and grepping the entry chunk.
- **State**: TanStack Form owns form values. Zustand (`src/stores/`) only for state several distant components share (drafts, open sheets, book scope, UI); read with narrow selectors. Visual toggles stay `useState`. Drafts: the form is the source while open and writes through to `draft-store` with a form listener, not an effect per field.
- **Size**: a file over ~300 lines gets split by responsibility (route file = loader/search + layout; sections and sheets in `components/<module>/`; pure helpers in `lib/`). Hard ceiling 400 lines, except generated files.
- **Behaviour**: same labels, messages, disabled rules, toasts, reset-after-save and payloads as today.

### Batches

0. ~~Foundation~~: `@tanstack/react-form` 1.33.6 + `zod` 4.6.7; `_definitions/form-fields.z.ts` (`firstError`, email, password, OTP, `matches`), `components/forms/` (`form-context.ts`, `field-shell.tsx` for label/hint/error + aria, `text-fields.tsx` text/password/textarea, `otp-field.tsx`, `username-field.tsx` with a debounced availability validator cached in Query, `form-parts.tsx` submit button + form error, `app-form.tsx` registering them), `hooks/use-debounced-value.ts`. Amount, date, time, select, segmented and switch fields arrive with the batch that first needs them.
1. ~~Auth pilot~~: `auth-card.tsx` (631 → 113 lines) split into `components/auth/` (login form, register form + its two `withForm` steps, shared bits); `forgot-password` form moved out of the route. Same payloads (checked in the browser), inline errors replace "Passwords don't match" toasts, sign-up blocks a taken username before submit. Zod + react-form ship in a lazy chunk (≈39 kB gzipped) that `index.html` doesn't preload; a forced `forms` chunk group pulled shared deps in and got preloaded, so the bundler's default split stays.
2. ~~Daily entry~~: transaction, split, settle, account and transfer sheets on `useAppForm` with `_definitions/{transaction,split,settlement,account}.z.ts` (`is*Ready` keeps the old disabled-until-valid rule, `to*Payload` builds the same bodies, checked in the browser incl. outbox PATCH/PUT sync meta). New fields: `AmountField`, `BigAmountField`, `DateField` (presets), `SegmentedField`, `AccountField` / `BookField` / `EventField`. The shell-mounted transaction and split sheets are thin hosts that `React.lazy` their form (`transaction-form.tsx`, `split-form.tsx`), preloaded on idle (`lib/preload.ts`). Each opening remounts the form (session key); drafts are written by a form `listeners.onChange` (dependent fields set first with `dontRunListeners`), so an untouched edit leaves no draft. `account-sheets.tsx` split into `account-sheet.tsx` + `transfer-sheet.tsx`.
3. ~~Money setup~~: categories (+ delete/move), budgets (category + overall), goals (+ contributions), books, share links, events, recurring (+ share with people, accept a shared one), reminders, each with `_definitions/<module>.z.ts` and its sheets in `components/<module>/` (route files keep the page). New fields: `IconField`, `ColorField`, `CategoryField`, `SwitchField`, `OptionCardsField`, `TimeField`, `SelectField`; `hooks/use-sheet-session.ts` gives every value-opened sheet its "keep content while closing, fresh form per opening" key. Field components now change through `useFieldChange`, which clears an `onBlur` error as soon as the user types (before, a field blurred empty stayed invalid until blurred again, which also hit batch 2). `periodLabel` / `copyLink` moved to `books/share-utils.ts` so `/s/$token` doesn't pull form code. `reminders.tsx` is still 576 lines (its non-form parts are batch 8). Accepting a shared recurring entry wasn't exercised in the browser (needs an invite from another account).
4. ~~Split & share~~: person (+ tag by @username), group (with "New person" adding straight to its members), person tag card, person link and "which category is this?" sheets on `useAppForm` with `_definitions/people.z.ts` and `person-share.z.ts` (reuses the book link's password / UPI rules); same bodies, checked in the browser. New field: `ChoiceGridField` (relation). The "New person" sheet stays a sibling of the group sheet so its submit can't bubble (through the portal) into the group form. Email is now checked inline (before, the browser's native check did it); a malformed @username is caught on blur instead of by the API. Files split: `routes/_app/split/index.tsx` 516 → 151 (`people-tab.tsx`, `split-tabs.tsx`), `people/$personId.tsx` 399 → 271 (`person-rows.tsx`), `person-links.tsx` 464 → 222 (`person-link-sheet.tsx`, `person-link-utils.ts`). The shared-category sheet wasn't exercised in the browser (needs a split tagged by another account).
5. ~~Settings~~: `routes/_app/settings.tsx` 816 → 62 lines, one card per section in `components/settings/` (profile, username + tagging + blocks, UPI, appearance, shortcuts, preferences, passkeys, password, danger zone). Name, username (the debounced availability check from batch 0), block, UPI, change password (mismatch now an inline error, not a toast), delete account and add passkey are `useAppForm` forms with `_definitions/profile.z.ts`; same bodies, checked in the browser. The colour and shortcut editors stay controlled widgets bound to one form field (`defaultValues` = the saved value, so it follows the server until edited; Cancel = reset; a validator blocks saving contrast errors / clashing keys). The instant-save toggles (theme mode, glass, dashboard, chat privacy, gestures, tagged expenses) aren't forms and stay as they were. `theme-editor.tsx` 436 → 231 (`theme-preview.tsx`, `theme-token-row.tsx`). Adding a passkey wasn't completed in the browser (WebAuthn prompt); the admin system-config page that shares the theme editor wasn't opened (demo isn't an admin; the split is a pure move).
6. Admin: users list, user detail (705 lines), system config (`withForm` per section).
7. Public pages: `/s/$token`, `/p/$token` (unlock, "I've paid" forms; page split).
8. Big non-form files: landing (`routes/index.tsx` 1.9k, `thematic-showcase`, `feature-bento`), receipt scanner, chat room + message actions, transactions / dashboard / reminders routes, `lib/offline/sync.ts` + `optimistic.ts`.
9. Per-module query hooks (one file per module: keys, queries, mutations) replacing `use-finance.ts` and inline `useQuery` calls; then revisit preloading and bundle size.

Verification per batch: `bun run typecheck`, `bun run lint`, `bun run build` (entry chunk free of zod / react-form), then each changed form in the browser against the local API: label focus, error text + `aria-invalid`, submit blocked while invalid, the request body (network panel) identical to before, toast and reset after save, sheets reset on reopen, offline queue still used where it was.
