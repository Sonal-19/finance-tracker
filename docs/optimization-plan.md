# Optimization plan (API, web, mobile): what's left

Only open work is listed; finished steps are removed (git history has them). Every step keeps the API contract unless it says otherwise. Verification per API step: the scenario diff in `apps/api/CLAUDE.md` ("Refactors that keep the contract"), `bun test`, `bun run check`.

## 1. API

1. `chat-service.ts` (≈1150 lines): split into `chat/rooms.ts`, `chat/messages.ts`, `chat/cards.ts`, `chat/balance.ts` behind `chatService` (its reads already live in `chat/queries.ts`). Same for the other services over 400 lines (`admin-service`, `share-service`, `split-service`, `recurring-share-service`): split by responsibility behind the same singleton.
2. `EXPLAIN ANALYZE` the prepared hot reads; add an index only on a seq scan. `budgets.category_id` has no index of its own (the unique `budgets_user_category` leads with `user_id`), which breaks the "every FK has an index" rule.
3. In-process cache for categories / accounts / books lists per user (read on every screen), invalidated by the owning service (the `userCacheService` pattern).
4. Person page reads every person's balance (`splitBalanceService.combined`) to show one; lists (`/people`, …) still return whole rows. Changing either is a contract change: ship it with both clients.

## 2. Web

1. Keep date-fns out of the first load: `lib/format.ts` and `lib/txn-period.ts` (both on the entry path) move to `Intl.DateTimeFormat` + string math on `yyyy-MM-dd`. Lazy screens can keep date-fns.
2. Toasts: load `sonner` lazily (a tiny `toast()` shim in `mutation-feedback.ts` that imports it on first use).
3. Charts: replace recharts (≈75 KB br) with small SVG components for the five charts (donut, bars, trend line, income/expense; the calendar is already custom). Same look and tooltips.
4. Landing: `LazyMotion` + `m` components (`domAnimation`) instead of `motion`, to drop most of motion from the logged-out page.
5. CSS: check the ≈157 KB stylesheet for unused theme presets / generated fallbacks; split landing-only CSS if large.
6. Budget gate: `scripts/check-bundle.ts` fails the build when the preloaded JS passes a set brotli size (start at today's size, lower it per step).

## 3. Mobile

1. Check `expo-quick-actions` and `expo-system-ui` against a few lines of native code in `modules/ft-native` before keeping them.
2. Query cache: per-query persistence (`experimental_createQueryPersister` over `lib/kv.ts`) instead of one `query-cache` value holding every query, so a change writes one file, not the whole cache.
3. Long lists still drawn with `ScrollView` + `.map` (`person/[id]`, `group/[id]`, `books`, `categories`): move the unbounded ones to `FlatList` (LegendList / FlashList only if `FlatList` measurably stutters). Reanimated stays.
4. Measure the release AAB/IPA (`bundletool get-size total`, Xcode app thinning report) and record it here. Android release APK (arm64), 2026-12-22: 37.0 MB (was 39.2). Biggest left: `libreactnative` 7.0, JS bundle 5.1, dex 5.3, Hermes 2.7, Reanimated + Worklets 3.0, screens 1.2, AVIF decoder (expo-image) 0.9, react-native-svg 0.8.

## 4. Code standards (all apps)

- Code is the documentation: names say what, a comment only says why (a constraint, a bug it avoids, a non-obvious invariant).
- Size: API services ≤ 400 lines, web ≤ 300 (hard 400), mobile ≤ 600.
- Controllers stay one line per route; services own every query; every fixed-shape query is prepared.
- Lazy by default on the web: anything not needed for the first paint of `/` or the app shell is imported only from route files, `React.lazy` parts or on demand.
- Mobile: a feature with native code goes in `ft-native` before a new library is added.
