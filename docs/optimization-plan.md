# Optimization plan (API, web, mobile)

Measured on 2026-12-11 from `main` (`e30294f`). Builds on `docs/api-refactor-plan.md` (module shape, phases 1–3 done); this is what is left and what comes next. Every step keeps the API contract (phase 2 rule) unless it says otherwise.

## Where we stand

| Area | Today | Gap |
| --- | --- | --- |
| API controllers | 27 controllers, ≤160 lines, no db, no try/catch | none: already a thin layer |
| API prepared queries | 89 `.prepare()` across services | ~250 query builders still built per call; biggest: `chat-service` (≈51), `recurring-share-service` (29, plain functions, no class), `admin-service` (27), `split-service` (17), `share-` / `person-share-service` (16 each), `split-tagging-service` (15), `people-service` (14), `report-service` (every dashboard read, 0 prepared) |
| API file size | — | `chat-service.ts` 1492 lines, `admin-service.ts` 780, `share-service.ts` 717, `split-service.ts` 595, `recurring-share-service.ts` 593 |
| Comments | 7 % of API lines, 3 % web, 5 % mobile | low already; the work is deleting comments that restate code (e.g. the doubled JSDoc on `dropPush` in `core-auth-service.ts`) and keeping only the why |
| Web first load | 186 KB brotli JS (723 KB raw) + 157 KB CSS raw | `outbox` chunk (preloaded) carries date-fns (97 KB src), sonner (68 KB src) and query-core; recharts chunk 75 KB br on the dashboard; landing chunk is 457 KB src of motion |
| Mobile JS bundle | 3.9 MB (iOS export) | app code 760 KB, reanimated 630 KB, expo-router 521 KB, gesture-handler 208 KB, svg 122 KB, qrcode 23 KB |
| Mobile assets | 4.2 MB of alternate-icon PNGs | 600–850 KB each at 1024 px, not optimised |
| Mobile runtime | query cache persisted as one SQLite value, rewritten (full `JSON.stringify`) at most every second | grows with every cached list for 7 days |

## 1. API

**Rule**: a query whose shape is fixed is a module-level `.prepare("<module>_<op>")`. A query with an optional filter gets one prepared variant per shape (see `bookService.countedCond` callers). Only truly dynamic filters (transaction search) are built per call.

1. `recurring-share-service.ts` → `recurringShareService` class, prepared reads/writes, `AppError` instead of `{ ok: false }` results. *(done)*
2. `report-service.ts`: prepare `totals` / `summary` / `calendar` per scope (`all included books`, `one book`, `account`, `event`): the dashboard hits these on every open.
3. `chat-service.ts`: split into `chat/rooms.ts`, `chat/messages.ts`, `chat/cards.ts`, `chat/balance.ts` behind `chatService`; prepare `roomsFor`, `roomMessages`, `markRead`, `hydrateMessages`, `splitCards`.
4. `split-service`, `split-tagging-service`, `people-service`, `share-service`, `person-share-service`: prepare the fixed lookups (by id + user, by token, by split).
5. `admin-service`: prepare the console reads; split users / sessions / stats.
6. `core-auth-service`, `passkey-service`, `otp-service`, `user-config-service`, `system-config-service`: small, prepare their single-row writes.
7. `EXPLAIN ANALYZE` each newly prepared hot read; add an index only on a seq scan. Open item from the refactor plan: `budgets.category_id` index.
8. In-process cache for categories / accounts / books lists per user (read on every screen), invalidated by the owning service.

Verification per step: the refactor plan's scenario diff (snapshot DB, scripted calls before/after, timestamps masked), `bun test`, `bun run check`.

## 2. Web

1. Keep date-fns out of the first load: `lib/format.ts` and `lib/txn-period.ts` (both on the entry path) move to `Intl.DateTimeFormat` + string math on `yyyy-MM-dd` (dates are already date-only strings). Other screens can keep date-fns since they are lazy.
2. Toasts: load `sonner` lazily (a tiny `toast()` shim in `mutation-feedback.ts` that imports it on first use).
3. Charts: replace recharts (75 KB br) with small SVG components for the five charts (donut, bars, trend line, income/expense, calendar is already custom). Same look and tooltips.
4. Landing: `LazyMotion` + `m` components (`domAnimation`) instead of `motion` to drop most of the 457 KB motion source from the logged-out page.
5. CSS: check the 157 KB stylesheet for unused theme presets / generated fallbacks; split landing-only CSS if large.
6. Budget gate: `scripts/check-bundle.ts` fails the build when the preloaded JS passes a set brotli size (start at today's 186 KB, lower it per step).

## 3. Mobile (native modules, size, speed)

Native (into `modules/ft-native`, one module per feature, per the existing README/check script):

1. **QR** (`FtQr`): CoreImage `CIQRCodeGenerator` on iOS, a small Kotlin QR encoder (zxing-core) on Android, returning a PNG/`expo-image` source. Drops the `qrcode` package and the per-module SVG rect drawing in `components/share/qr.tsx`.
2. **Snapshot** (`FtSnapshot`): render a view to an image (`UIGraphicsImageRenderer.drawHierarchy`, Android `View.drawToBitmap`). Replaces `react-native-view-shot` (share card, link share).
3. **Network** (`FtNetwork`): `NWPathMonitor` / `ConnectivityManager` callback for the outbox. Replaces `expo-network`.
4. Check `expo-quick-actions` and `expo-system-ui` against a few lines of native code before keeping them (rule: prefer own native modules, check native deps first).

Speed:

5. Query cache: per-query persistence (`experimental_createQueryPersister` with the SQLite kv-store) instead of one value holding every query, so a change writes one row, not the whole cache.
6. Long lists still drawn with `ScrollView` + `.map` (`person/[id]`, `group/[id]`, `(tabs)/index`, `books`, `categories`): move the unbounded ones to `FlatList` (or `LegendList`/FlashList only if `FlatList` measurably stutters).
7. Reanimated stays (≈250 animated call sites incl. crop and scan effects); no swap.

Size:

8. Alternate icons: add lossless optimisation (oxipng) and a palette pass where it is visually identical, in `brand/build.ts` (never by hand); target < 200 KB each.
9. Measure the release AAB/IPA after each native swap (`bundletool get-size total`, Xcode app thinning report) and record it here.

## 4. Code standards (all apps)

- Code is the documentation: names say what, a comment only says why (a constraint, a bug it avoids, a non-obvious invariant). Delete comments that restate the next line; keep JSDoc on exported service methods only when the name can't carry it.
- Size: API services ≤ 400 lines (split by responsibility behind the same singleton), web ≤ 300 (hard 400), mobile ≤ 600 (as `apps/mobile/CLAUDE.md`).
- Controllers stay one line per route; services own every query; every fixed-shape query is prepared.
- Lazy by default on the web: anything not needed for the first paint of `/` or the app shell is imported only from route files, `React.lazy` parts or on demand.
- Mobile: a feature with native code goes in `ft-native` before a new library is added.

## Progress

- 2026-12-11: plan written.
- 2026-12-11: API 1 done. `recurringShareService` class; 10 fixed-shape reads prepared (`rshare_*`), the two `inArray` list reads stay built per call; `{ ok: false }` results became `AppError` (same status and message); `incoming` matches categories in parallel instead of one by one. Callers in `recurring-rule-service.ts` and `people-service.ts` updated. Checked: a 27-call two-user scenario (share, accept, owner edit with pause/resume and restart, amount change, leave, reinvite, decline, unshare, delete, every error path) plus every notification it sent, and the untag path, identical against the old code on restored copies of the dev DB. The file grew to 667 lines (prepared statements sit at module level): splitting the queries out is part of the size rule.
- 2026-12-11: API prepared everywhere it can be. 229 `.prepare()` (was 89). Helpers in `db/prepared.ts`: `p`, `anyOf(column, name)` (`= any($n::int[])`, so id lists stay prepared), `param<T>` (placeholders in insert values / `set`), `variants(build)` (one statement per optional-filter shape, built on first use; shape keys must not collide, e.g. reports use capitals so "all" never reads as a filter). Chat reads and hot writes live in `lib/services/chat/queries.ts` (chat-service 1492 → 1145 lines). Hot writes prepared too: chat message bump / read mark / hide, last seen, share view counts, push bookkeeping, user config save. Left built on purpose: queries on `tx` (a prepared statement runs on the pool, outside the transaction), subqueries inside prepared statements, the transaction search (too many filter shapes), boot-time loads, bulk inserts of variable length. Checked with `old vs new` diffs on restored DB copies: 139 calls (every list, people/split pages, all public link shapes incl. claims and CSV, admin console) and 80 calls (every report scope, chat send/reply/read/hide/delete/paging): identical apart from the new `SHARE.QR` default. That diff caught one regression on the way (report shape key "all" matched the account filter), fixed.
- 2026-12-11: Mobile. Icons: `brand/build.ts` flattens opaque PNGs, palette-reduces them when visually lossless (pngquant ≥ 90) and recompresses (oxipng): shipped PNGs 6.6 MB → 2.3 MB, `apps/mobile/assets` 5.6 MB → 2.0 MB; share cards draw the 120 px thumbnail instead of the 1024 px icon (658 KB → 5 KB in both apps' JS assets). Native modules `FtQr` (CoreImage / zxing encoder), `FtSnapshot` (view → JPEG) and `FtNetwork` (NWPathMonitor / ConnectivityManager) replace `qrcode`, `react-native-view-shot` and `expo-network`. QR codes are redrawn in JS from the native grid: SpentOwl badge in the middle (error correction H), rounded finder eyes, styles Dots / Smooth / Classic (`USER_CONFIG.SHARE.QR`, picker on the share screens and in Settings → Sharing on both apps), larger codes with a thinner white frame. iOS Simulator build compiles and links; not yet checked on screen (the Simulator stalled), Android not built yet.