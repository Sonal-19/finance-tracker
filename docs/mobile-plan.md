# iOS app plan

Goal: native iOS app (`apps/mobile`, Expo SDK 58) with the web's features, fully offline, instant, iOS 26 look. Name **SpentOwl** (App Store: "SpentOwl: Expenses & Splits"), bundle `lol.u4.ft`, team `8TS6Q6LYTG`. Architecture notes live in `CLAUDE.md` (Mobile app + Mobile account-free mode); this file is only status + the work queue.

## Rules for every task

- **One logic, two shells**: anything not UI (maths, parsing, rules, defaults) goes in `apps/api/src/lib/utils/*` (pure, React Native-safe, no `$/env`/db imports) and both apps import it. Never re-implement server rules in the app.
- **Works without an account**: a new screen either reads/writes through `either()` + `lib/local.ts` (add the `localApi` reader, keep its shape checked in `local-check.ts`) or is gated with `useIsGuest()` → `AccountNeeded` / `askForAccount()`. Account-only routes go in the `!!token` guard in `_layout.tsx`.
- **Offline with an account**: daily-entry writes go through `lib/outbox.ts` (`clientId`, `baseUpdatedAt`/`editedAt`); screens overlay pending ops.
- Check the versioned Expo docs before touching an Expo API (`apps/mobile/AGENTS.md`). Add native libs with `bunx expo install <pkg>@<version at least 2 weeks old>`.
- Done = `bun run typecheck` + `bunx biome check` clean, built and tried in the Simulator (Release build: `xcodebuild … -configuration Release -sdk iphonesimulator`, needs `LANG=en_US.UTF-8` for `pod install`), `CLAUDE.md` updated in one line if a rule changed. (`expo lint` is broken by TypeScript 7; Biome is the linter.)
- Keep each task to one PR; don't mix two queue items.

## Done (v1.0, 4 Dec 2026)

Home, Transactions, add/edit/detail, Payment methods, Categories, Books, Budgets, Settings (app icon, haptics/swipe, widgets/Siri help, privacy/support, delete account); Split & share (people, person, groups, bill, settle, tag by @username, remind); Chat (rooms, cards, replies, delete, typing, ticks, WebSocket); outbox for transactions/bills/payments/chat; SQLite query cache; widgets (Spending, Quick Add, Recent), Live Activity, Control Center, Siri intents, quick actions, deep links; alternate icons; layered Icon Composer icon (Default/Dark/Clear/Tinted); onboarding + account-free mode + sign up/in/passkey + move device data into the account; AASA on spentowl.com (`webcredentials`).

## Release checklist (v1.0 → TestFlight → App Store)

- [x] Archive from Xcode (automatic signing, `-allowProvisioningUpdates`) works; see "How to ship a build".
- [ ] App Store Connect app record for `lol.u4.ft` (upload fails without it), then the upload.
- [ ] App Store Connect: privacy labels (name, email, financial info, photos, user ID, device ID; linked, not tracking), category Finance, subtitle, keywords, support/privacy URLs (`spentowl.com/support`, `/privacy`).
- [ ] `support@spentowl.com` mailbox reachable.
- [ ] Review demo account on prod with seed data (password login) in the review notes.
- [ ] Screenshots 6.9" + 6.5" from the Simulator.
- [ ] External TestFlight group → beta review → release.
- [ ] Check `device_push_tokens.environment = production` for TestFlight installs.

### How to ship a build

```bash
cd apps/mobile && CI=1 bunx expo prebuild --clean --platform ios && (cd ios && LANG=en_US.UTF-8 pod install)
cd ios && xcodebuild -workspace FinanceTracker.xcworkspace -scheme FinanceTracker -configuration Release -destination 'generic/platform=iOS' -archivePath build/SpentOwl.xcarchive -allowProvisioningUpdates archive
xcodebuild -exportArchive -archivePath build/SpentOwl.xcarchive -exportOptionsPlist <ExportOptions: method app-store-connect, destination upload, manageAppVersionAndBuildNumber> -allowProvisioningUpdates
```
Bump `expo.version` in `app.json` for a new marketing version; build numbers are bumped by the upload.

## Work queue (one agent task each, in order)

Each item: what, where, done when. Pick the first unchecked one.

1. **Book switcher on Home** (1.0.x). Header menu like web `book-store.ts`; pass `bookId` to summary/budgets/transactions hooks (and `localApi`). Done: switching books changes every Home number, persists per user, reset by sign-out.
2. **Shared sync package** (`packages/sync`). Move the platform-free parts of web `lib/offline/*` and mobile `lib/outbox.ts` into one package with adapters (storage, notify, online, files); both apps on the same query keys. Done: web tests/flows unchanged, mobile outbox imports it, ~400 lines fewer.
3. **Receipt scan, on-device** (1.2). VisionKit document camera + Vision OCR in `modules/ft-native` → word/box shape of Document AI → existing parser `lib/utils/receipt.ts` runs on the phone (works offline and for guests). "Read again" calls `/api/receipts/scan` (account only). Fly-into-fields animation with Reanimated; Reduce Motion = cross-fade. Done: scan → prefilled add sheet, photo attached on save (account) or kept as a local file (guest).
4. **Auto-scan inbox**: Share extension + Photos picker ("scan last receipt photo"); Control Center "Scan receipt" button. Depends on 3.
5. **Bank SMS via Shortcuts**: App Intent "Log from bank message" parsing amount/merchant/card (pure parser in `lib/utils/bank-sms.ts` with fixtures + `bun test`). Guest: writes to `local.ts` through the App Group queue. Done: a Shortcuts automation logs an HDFC/ICICI/SBI SMS correctly.
6. **Interactive widgets**: Quick Add category buttons run an App Intent that posts to the API, or queues in the App Group for the app to flush (guest → local store).
7. **Delta sync mirror** (1.3). API `GET /api/sync/changes?since=` + `sync_tombstones`; app pulls into SQLite tables; lists/search/reports read SQLite. Also lets guest data and account data share one store later.
8. **Reports & charts** (1.4). Month/year, categories, trends (Swift Charts via `@expo/ui` or `ft-native`); pure report maths shared with `localApi.summary`.
9. **Recurring, reminders, goals, events** (1.4). Same API; reminders via local notifications for guests.
10. **Split extras**: Shared with me decisions, disputes, person share links, group create/edit, presence dots, swipe-to-reply.
11. **More surfaces** (1.5+): Spotlight, notification actions (reply, settle, accept), lock-screen budget widget, StandBy, Focus filters per book, Sign in with Apple, Apple Watch quick add.
12. **Android** after iOS 1.2: same app, FCM already on the server; adaptive icon exists.
