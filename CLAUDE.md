# Finance Tracker (SpentOwl)

Product **SpentOwl** at `https://spentowl.com`; code, bundle IDs and repo stay `finance-tracker` / `lol.u4.ft`. Bun workspaces: `apps/api` (Elysia + Drizzle + Postgres), `apps/web` (Vite + React 19 + TanStack Router/Query), `apps/mobile` (Expo SDK 58, iOS first). Each app has its own `CLAUDE.md` with feature detail; read it before working there. Mirrors `~/Developer/Projects/shimlawale-crm`.

- Ports: API **4300**, web **3300** (Vite proxies `/api`). DB `finance_tracker` on local Postgres.
- Commands: `bun run dev`, `bun run typecheck`, `bun run lint` (Biome check incl. formatting + `expo lint`; `lint:fix` fixes), `bun run check` (lint + typecheck), `bun run --cwd apps/api db:push | db:seed`, `bun test` in `apps/api`.
- TypeScript: `typescript` is aliased to `@typescript/typescript6` in every package.json (the TS 6 API, which typescript-eslint/`expo lint` need; TS 7 has none yet) and TS 7 is `@typescript/native` (its `tsc`). Typecheck is `bun check`. Drop the alias once typescript-eslint supports TS 7.
- CI/CD (`docs/ci-cd.md`): every push to `main` deploys API/web (`deploy.yml`) and uploads Android to Play internal (`mobile-release.yml`) after `ci.yml`; secrets come from Proton Pass vault "SpentOwl CI" (only `PROTON_PASS_TOKEN` is in GitHub), the runner reaches `oc` via Tailscale SSH.
- Prod: API is the systemd service `finance-tracker-api` on `root@oc` (`scripts/finance-tracker-api.service`, logs `/root/finance-tracker/server/server.log`); Bun loads `server/.env` itself. `bun run deploy:backend`, `server:status|logs|events|restart`. nginx `tracker.conf` serves spentowl.com and 301s www and the retired `ft.u4.lol` / `tracker.com.u4.lol`.
- Brand assets (all icons, favicons, `public/owl.svg`) come from `bun brand/build.ts`; never edit them by hand. Mobile release + work queue: `docs/mobile-plan.md`; open optimizations: `docs/optimization-plan.md`.

## Rules everywhere

- **Money**: integers (bigint) in paise everywhere: stored, sent and accepted. Web shows them only via `formatAmount` / `formatAmountShort` / `formatSignedAmount` (`lib/format.ts`, en-IN); forms use `toAmount` / `fromAmount`. API: `lib/utils/money.ts`. INR only; USD input is converted server-side (`fx-service.ts`) and the original is kept in `original_amount` / `original_currency` / `fx_rate`. Totals use INR only. Never write a currency symbol on a screen: use `CURRENCY_SYMBOL` / `APP_CURRENCY` from `$/lib/utils/currency` (the Swift widget uses `Money.symbol`).
- **Dates**: date-only `yyyy-MM-dd` strings in `Asia/Kolkata`; Eden uses `parseDate: false`. Web inputs: `DateInput` / `TimeInput` (`components/common/`), never `<input type="date|time">`.
- **API**: every response is `ok()` / `fail()` (web unwraps with `call()` / `callMsg()`). Logged-in routes use `protectedUser`, grouped in `controllers/index.ts`. Every query filters by the session `user.id`, never an id from the body. Only `admin-controller.ts` reads across users, and it never returns anyone's amounts.
- **Schema**: no boolean columns. State is a pgEnum `status` + a changed-at timestamp; "one of many" is a nullable timestamp + partial unique index (`default_since`, `active_since`); two-way choices are enums. The API takes and returns the same enums. Every foreign key has an index (partial when mostly null). Rows with history are archived, not deleted (accounts, books).
- **User cache**: `protectedUser` reads `userCacheService`, so every write to `users` calls `userCacheService.set(row)` or `.invalidate(id)`.
- **Accounts** = "Payment methods" in the UI only. `transactions.account_id` / `book_id` are NOT NULL; omitting them uses the defaults (`accountService.resolve` / `bookService.resolve`). Transfers never appear in income/expense reports.
- **Books**: reports and budgets filter with `bookService.countedCond(userId, bookId?)` (one book, else only `included` books); account balances ignore books.
- **Splits**: `computeShares` (server) and `previewShares` (web, shared with mobile via `$/lib/utils/split-shares`) must stay identical. The user's own share is a transaction with `split_id`; edit it via the split.
- **Config**: per-user settings go in `user_config` (`userConfigService`, `USER_CONFIG` defaults), never new columns on `users`. Runtime switches are `SYSTEM_CONFIG`; always read `systemConfigService.SYSTEM_CONFIG`, never the raw export (adding one: `docs/HOW_TO_ADD_SYSTEM_CONFIG_FIELD.md`).
- **Shared code** in `apps/api/src/lib/utils/` (imported as `$/lib/utils/...`) is used by the web and the iPhone app: theme, shortcuts, reminders, receipt parser, crop geometry, defaults, split shares. Keep it free of server-only and Node-only code, React Native-safe.
- **Colours**: only theme tokens (`lib/utils/theme.ts`), never hard-coded; income `--chart-income` / expense `--chart-expense`, text `text-income` / `text-expense` with +/− signs. Mobile: `useColors()`, text on fills uses `onColor()`.
- **UPI**: never open a `upi://` link or add a "Pay with UPI app" button (NPCI blocks it). UPI is a QR to scan plus a copyable ID; `upiLink` only fills the QR.
- **Offline writes**: transactions, transfers, splits and settlements go through the outbox on both clients. Creates send `clientId`; edits send `baseUpdatedAt` + `editedAt` (latest edit wins, 409 with the current row otherwise). Other writes need a connection.
- **Per-user device data** (outbox, drafts, book switcher, caches) must be dropped in `claimDevice` / `forgetDevice` (web) and on sign-out (mobile). Anything new kept per user goes there too.
- Single API instance is assumed (in-memory chat hub, username map, passkey challenges, rate limits).
- Dev OTP `123456` works when `NODE_ENV !== "production"`.
