# SpentOwl

Expense tracker and bill splitter at `https://spentowl.com`. Code, bundle IDs and repo are named `finance-tracker` / `lol.u4.ft`. The code is the documentation: this file holds only what it can't say. It is the only `.md` in the repo; don't add others.

- `apps/api`: Elysia, Drizzle, Postgres (port 4300, local db `finance_tracker`)
- `apps/web`: Vite, React 19, TanStack Router/Query/Form (port 3300, proxies `/api`)
- `apps/mobile`: Expo SDK 58, iPhone and Android (Metro port 8300)

```bash
bun run dev                              # api + web
bun run check                            # size + lint + format + typecheck; `bun run lint:fix` fixes
bun test --cwd apps/api
bun run --cwd apps/api db:push           # also db:seed, db:make-admin <email>
bun run --cwd apps/mobile ios:sim        # build and open on the Simulator
```

Bun 1.5 is the whole toolchain (`bunfig.toml`). Only `apps/mobile` keeps ESLint and `typescript` (aliased to TS 6 for typescript-eslint). Dev OTP is `123456`.

## Finding things

Search for the symbol, then read only that file. Names are predictable:

| Looking for | Where |
| --- | --- |
| A table, enum or its types | `api/src/db/schema/{users,ledger,recurring,splits,links,chat,config}.ts`, all enums in `enums.ts` |
| A route | `api/src/controllers/<module>-controller.ts`, one line each |
| Request shapes | `api/src/lib/validations/<module>-validations.ts` |
| Logic / its SQL | `api/src/lib/services/<module>-service.ts` / `<module>-queries.ts`; chat in `services/chat/` |
| Code shared by all apps | `api/src/lib/utils/`, imported as `$/lib/utils/...` |
| Web data | `web/src/hooks/use-<module>.ts`, keys in `lib/query-keys.ts`, form schemas in `_definitions/<module>.z.ts` |
| Mobile data | `mobile/src/lib/<module>.ts`, guests in `lib/local/` |
| A model feature to copy | `mobile/src/app/month.tsx` with `components/month/` |
| A screen's state | `use-<screen>.ts` beside its section components in `components/<module>/` |
| Client state (zustand) | `web/src/stores/`, `mobile/src/lib/*-store.ts` |
| Native code | `mobile/modules/ft-native`, `mobile/targets` (widget, share extension) |

## Writing code

- Files stay under 300 lines and this is the only `.md`: `bun run check:size` (in `check` and CI) fails otherwise. Older long files are capped in `scripts/large-files.json`; the caps only go down, so split a file you need to grow. A screen is layout only: state and handlers in a `use-*.ts` hook, sections as components taking that hook's state, styles in `*.styles.ts`. State shared between screens goes in a zustand store.
- Before adding a component, hook or query, search for one to reuse. Add only what the feature needs: no unused options, wrappers, dependencies, plan files or leftover code.
- No comments that restate code. One line, only for a trap the code can't show.
- Controllers validate, call a service, return `ok()` / `fail()`. Services own the queries and throw `AppError`. Fixed-shape queries are prepared; queries on `tx` are not (a prepared one runs outside the transaction).
- Shared utils stay free of Node, env and db imports: React Native loads them.

## Rules

- **Money** is integer paise everywhere. Format only with `formatAmount*`, parse with `toAmount`, symbol from `CURRENCY_SYMBOL`. USD is converted on the server; totals are INR.
- **Dates** are `yyyy-MM-dd` strings in `Asia/Kolkata`. Web uses `DateInput` / `TimeInput`, never native date inputs.
- **Every query filters by the session `user.id`**, never an id from the body. Only `admin-service` reads across users, and it never returns amounts.
- **Schema**: no booleans (enum + timestamp, or a nullable timestamp with a partial unique index); every foreign key is indexed; rows with history are archived, not deleted. Deploy runs `db:push --force`, so diff `drizzle-kit generate` output first. `drizzle.config.ts` must point at `schema/index.ts`; the folder would load each table twice.
- Every write to `users` calls `userCacheService.set` or `.invalidate`.
- **Config**: per-user settings go in `USER_CONFIG`, runtime switches in `SYSTEM_CONFIG` (read through `systemConfigService`). A new key also needs its update schema and, for admins, a field in `system-config-sections.tsx`.
- "Payment methods" in the UI are `accounts`. Transfers never count as income or expense. Reports filter with `bookService.countedCond`; balances ignore books.
- **Agents** (`agents` table, `agent-*` services) send their own bearer token, checked before the cookie. They reach only the routes listed in `agent-rules.ts`: add a new money route there, and never profile, sign-in, sharing, chat or admin ones. The guide at `/api/agent` is made from the real routes. `agentController` stays first in `controllers/index.ts`, or waiting tokens are refused.
- `computeShares` (API) and `previewShares` (clients) must give identical results. A user's own share of a bill is edited through the split.
- **UPI** is a QR and a copyable ID. Never open a `upi://` link: NPCI blocks it.
- **Offline**: transactions, transfers, splits, settlements and chat go through the outbox with a `clientId`; edits send `baseUpdatedAt` + `editedAt`. Anything stored per user on a device is dropped in `claimDevice` / `forgetDevice` (web) and on sign-out (mobile).
- **Colours** come from theme tokens only (`theme-tokens.ts`, `useColors()`). `border` is for edges and dividers; tracks, chips and pressed rows use `fill` (`c.surface` on mobile, `bg-muted` on web). After changing a base palette, update the fallbacks in `styles.css` and `targets/widget`; `theme.test.ts` checks contrast. Changing a default in `USER_CONFIG` misses saved rows: see `withNewDefaults`.
- Never sign in with Apple/Google by matching email. `clientIp` trusts only `X-Real-IP`.
- The API is one process: chat hub, caches and rate limits are in memory.
- **Web bundle**: chat, the scanner, forms and zod are lazy; never import them from the shell, nav or stores. Route files export only `Route`.
- `brand/build.ts` generates every icon and `owl.svg`; never edit those by hand.

## Mobile

- Check the versioned docs (`https://docs.expo.dev/versions/v58.0.0/`) before using an Expo API. Install with `bunx expo install`.
- `ios/` and `android/` are generated. Configure in `app.json`, `plugins/`, `targets/`.
- A new feature works without an account (`either()` + `lib/local`) or is gated with `useIsGuest()`.
- Never use `@expo/ui/swift-ui`, `expo-symbols`, `ActionSheetIOS`, `Alert.prompt` or RN's `Switch` in a screen: they break on Android. Use `components/native/*`, `components/symbol`, `lib/action-sheet`, `lib/prompt`. A new icon needs `bun scripts/make-symbols.ts`. Use `expo-image`, not RN's `Image`.
- Editing an untagged person must always offer tagging them on SpentOwl (`person/new.tsx`, `canTag`). Don't remove it.
- Buttons are `NativeButton`; rows are `ListRow` in a `RowCard`, which draws nothing else.
- A tab's list must be the screen's first view, or the large title won't collapse. `Stack.Toolbar` accepts only its own items as direct children. No bottom toolbar on a zoom-pushed screen: it kills the swipe back.
- SwiftUI hosts in scrolling content spread `IN_SCROLL`. Android sheets use the `sheet` options in `_layout.tsx` and a `SheetScrollView` root.
- Small native features go in `ft-native`: Swift, Kotlin, `src/<feature>.ts`, `expo-module.config.json`. Typecheck compares them and reads `/** @platform ios|android */`. Android tile class names, push channel ids and `SpendingActivityAttributes` must not change.
- New public paths go in both the AASA file and `intentFilters`. A new Android signing key goes in `assetlinks.json`, `ANDROID_CERT_SHA256` and Google Cloud.
- **iOS builds**: JS and Swift edits need no prebuild. For config changes use `ios:sim --prebuild`; plain `expo prebuild` throws `Pods/` away.
- **Android builds** need JDK 21 (`JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home`) and `ANDROID_HOME=~/Library/Android/sdk`; arm64 only. Prebuild with `CI=1 bunx expo prebuild --platform android --no-install --no-clean`, then `./gradlew :app:assembleDebug`. Never kill Gradle halfway: it leaves library jars broken. Reach the Mac with `adb reverse tcp:8300 tcp:8300` and `tcp:4300`.
- Versions live in `app.json`; change them with `bun app:version`.

## Shipping

- A push to `main` deploys: API and web to `root@hishivam` (Tailscale SSH), Android to Play internal, iOS to TestFlight. By hand: `bun run deploy:backend` / `deploy:frontend` (`-- --rollback`), `server:status|logs|restart`.
- CI secrets are in the Proton Pass vault "SpentOwl CI"; GitHub holds only `PROTON_PASS_TOKEN`. To add one: a field there plus a line in the workflow's load step. The repo's Actions logs are public.
- Renew before they expire: `PROTON_PASS_TOKEN` 2027-12-06 (`pass-cli personal-access-token renew --personal-access-token-name spentowl-github-ci --expiration 1y`), Apple CI certificates 2027-12-07 (replace the p12 fields in the vault).
- Store listing and review answers: `apps/mobile/store/*.txt`.
