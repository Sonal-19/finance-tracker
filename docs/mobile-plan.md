# iOS app plan

Goal: native iOS app (`apps/mobile`, Expo SDK 58) with the web's features, fully offline, instant, iOS 26 look. Name **SpentOwl** (App Store: "SpentOwl: Expenses & Splits"), bundle `lol.u4.ft`, team `8TS6Q6LYTG`. Architecture notes live in `apps/mobile/CLAUDE.md`; this file is only what's left to ship and build. Finished items are removed (git history has them).

## Rules for every task

- **One logic, two shells**: anything not UI (maths, parsing, rules, defaults) goes in `apps/api/src/lib/utils/*` (pure, React Native-safe, no `$/env`/db imports) and both apps import it. Never re-implement server rules in the app.
- **Works without an account**: a new screen either reads/writes through `either()` + `lib/local.ts` (add the `localApi` reader, keep its shape checked in `local-check.ts`) or is gated with `useIsGuest()` → `AccountNeeded` / `askForAccount()`. Account-only routes go in the `!!token` guard in `_layout.tsx`.
- **Offline with an account**: daily-entry writes go through `lib/outbox.ts` (`clientId`, `baseUpdatedAt`/`editedAt`); screens overlay pending ops.
- Check the versioned Expo docs before touching an Expo API (`apps/mobile/AGENTS.md`). Add native libs with `bunx expo install <pkg>@<version at least 2 weeks old>`.
- Done = `bun run typecheck` + `bunx biome check` clean, built and tried in the Simulator (Release build: `xcodebuild … -configuration Release -sdk iphonesimulator -allowProvisioningUpdates`, signed: `CODE_SIGNING_ALLOWED=NO` drops the entitlements, so the Keychain, sign-in and App Group fail; `EXPO_PUBLIC_API_URL=http://localhost:4300` points it at the local API; needs `LANG=en_US.UTF-8` for `pod install`), `CLAUDE.md` updated in one line if a rule changed.
- Keep each task to one PR; don't mix two queue items.

## Release: still open

- [ ] External TestFlight group → beta review → release.
- [ ] FCM on prod: `FIREBASE_PROJECT_ID=finance-tracker-423c5` + `FIREBASE_SERVICE_ACCOUNT_KEY_B64` (a key for `firebase-adminsdk-fbsvc@finance-tracker-423c5`); Android config is `apps/mobile/google-services.json`.

App Store Connect: app `lol.u4.ft` (Apple ID 6842924085, SKU `spentowl-ios`), internal TestFlight group "Team", review demo account `appreview` on prod (password in gitignored `apps/mobile/review-account.local.json`), screenshots in `apps/mobile/store-screenshots/`.

### How to ship a build

```bash
cd apps/mobile && bun ios:prepare   # clean prebuild (required by apple-targets) keeping Pods/, then pod install; see apps/mobile/CLAUDE.md
cd ios && xcodebuild -workspace FinanceTracker.xcworkspace -scheme FinanceTracker -configuration Release -destination 'generic/platform=iOS' -archivePath build/SpentOwl.xcarchive -allowProvisioningUpdates archive
xcodebuild -exportArchive -archivePath build/SpentOwl.xcarchive -exportOptionsPlist <ExportOptions: method app-store-connect, destination upload, manageAppVersionAndBuildNumber> -allowProvisioningUpdates
```

Bump `expo.version` in `app.json` for a new marketing version; build numbers are bumped by the upload.

## Work queue (one TestFlight build per item)

Order = what users feel most. Several items are partly built: check the app and `apps/mobile/CLAUDE.md` before starting one, and delete the item here when it's done.

1. **Split & share**: bill edit/delete through the outbox (today they need a connection), Shared with me (accept/decline, category sheet with `categoryMatch`), disputes (open/withdraw/resolve), group create/edit/members, pending claims confirm/dismiss, untag/link a person, CSV share sheet.
2. **Chat**: long press → selection mode (multi-select; reply / copy / delete for me / for everyone, like web `useChatUi`), quote tap jumps to the original (loads older pages), presence dot + last seen, typing dots in list rows.
3. **Transactions page**: account and event filters, multi-select long press → bulk delete / move book.
4. **Reports & charts**: month/year, categories, trends; shared report maths with `localApi.summary`.
5. **Goals** (lists + forms on the same API); guests get local notifications for reminders.
6. **Payment method page**: account detail with transfers (create/edit in the outbox).
7. **Settings parity**: Dashboard (hero/accounts strip), passkeys list/add/remove, sessions / sign out others.
8. **Shared sync package** (`packages/sync`): one outbox/overlay for web + mobile (adapters for storage, notify, online, files).
9. **iPhone extras**: Bank SMS via Shortcuts (`lib/utils/bank-sms.ts`), interactive Quick Add widget, delta sync mirror, Spotlight, notification actions, StandBy, Focus filters per book, Sign in with Apple, Watch quick add.
