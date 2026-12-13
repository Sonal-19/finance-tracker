# iOS app plan

Goal: native iOS app (`apps/mobile`, Expo SDK 58) with the web's features, fully offline, instant, iOS 26 look. Name **SpentOwl** (App Store: "SpentOwl: Expenses & Splits"), bundle `lol.u4.ft`, team `8TS6Q6LYTG`. Architecture notes live in `CLAUDE.md` (Mobile app + Mobile account-free mode); this file is only status + the work queue.

## Rules for every task

- **One logic, two shells**: anything not UI (maths, parsing, rules, defaults) goes in `apps/api/src/lib/utils/*` (pure, React Native-safe, no `$/env`/db imports) and both apps import it. Never re-implement server rules in the app.
- **Works without an account**: a new screen either reads/writes through `either()` + `lib/local.ts` (add the `localApi` reader, keep its shape checked in `local-check.ts`) or is gated with `useIsGuest()` → `AccountNeeded` / `askForAccount()`. Account-only routes go in the `!!token` guard in `_layout.tsx`.
- **Offline with an account**: daily-entry writes go through `lib/outbox.ts` (`clientId`, `baseUpdatedAt`/`editedAt`); screens overlay pending ops.
- Check the versioned Expo docs before touching an Expo API (`apps/mobile/AGENTS.md`). Add native libs with `bunx expo install <pkg>@<version at least 2 weeks old>`.
- Done = `bun run typecheck` + `bunx biome check` clean, built and tried in the Simulator (Release build: `xcodebuild … -configuration Release -sdk iphonesimulator -allowProvisioningUpdates`, signed: `CODE_SIGNING_ALLOWED=NO` drops the entitlements, so the Keychain, sign-in and App Group fail; `EXPO_PUBLIC_API_URL=http://localhost:4300` points it at the local API; needs `LANG=en_US.UTF-8` for `pod install`), `CLAUDE.md` updated in one line if a rule changed. (`expo lint` is broken by TypeScript 7; Biome is the linter.)
- Keep each task to one PR; don't mix two queue items.

## Done (v1.0, 4 Dec 2026)

Home, Transactions, add/edit/detail, Payment methods, Categories, Books, Budgets, Settings (app icon, haptics/swipe, widgets/Siri help, privacy/support, delete account); Split & share (people, person, groups, bill, settle, tag by @username, remind); Chat (rooms, cards, replies, delete, typing, ticks, WebSocket); outbox for transactions/bills/payments/chat; SQLite query cache; widgets (Spending, Quick Add, Recent), Live Activity, Control Center, Siri intents, quick actions, deep links; alternate icons; layered Icon Composer icon (Default/Dark/Clear/Tinted); onboarding + account-free mode + sign up/in/passkey + move device data into the account; AASA on spentowl.com (`webcredentials`).

## Release checklist (v1.0 → TestFlight → App Store)

- [x] Archive from Xcode (automatic signing, `-allowProvisioningUpdates`) works; see "How to ship a build".
- [x] App Store Connect app record for `lol.u4.ft` (Apple ID 6842924085, SKU `spentowl-ios`), build 1.0.0 (1) uploaded and in the internal TestFlight group "Team".
- [x] App Store Connect: privacy labels (answered; publish pending) (name, email, financial info, photos, user ID, device ID; linked, not tracking), category Finance, subtitle, keywords, support/privacy URLs (`spentowl.com/support`, `/privacy`).
- [x] `support@spentowl.com` mailbox reachable.
- [x] Review demo account on prod (`appreview`, seeded; password in gitignored `apps/mobile/review-account.local.json`), notes filled.
- [x] Screenshots 6.9" iPhone + 13" iPad from the Simulator in `apps/mobile/store-screenshots/` (upload to ASC by hand).
- [ ] External TestFlight group → beta review → release.
- [x] APNs key on prod: `APNS_KEY_ID=8ZY7CULDAB` (team key, Sandbox & Production, all topics), `APNS_TEAM_ID=8TS6Q6LYTG`, `APNS_KEY_P8_B64` in `server/.env` (added 4 Dec), restart (without them `/api/push/native` answers 503 and no iPhone ever registers; `device_push_tokens` was empty on 4 Dec).
- [x] Check `device_push_tokens.environment = production` for TestFlight installs.
- [ ] FCM on prod: `FIREBASE_PROJECT_ID=finance-tracker-423c5` + `FIREBASE_SERVICE_ACCOUNT_KEY_B64` (a key for `firebase-adminsdk-fbsvc@finance-tracker-423c5`); Android config is `apps/mobile/google-services.json`.

### How to ship a build

```bash
cd apps/mobile && bun ios:prepare   # clean prebuild (required by apple-targets) keeping Pods/, then pod install; see apps/mobile/CLAUDE.md
cd ios && xcodebuild -workspace FinanceTracker.xcworkspace -scheme FinanceTracker -configuration Release -destination 'generic/platform=iOS' -archivePath build/SpentOwl.xcarchive -allowProvisioningUpdates archive
xcodebuild -exportArchive -archivePath build/SpentOwl.xcarchive -exportOptionsPlist <ExportOptions: method app-store-connect, destination upload, manageAppVersionAndBuildNumber> -allowProvisioningUpdates
```

Bump `expo.version` in `app.json` for a new marketing version; build numbers are bumped by the upload.

## Work queue: web parity, then iPhone-only (one TestFlight build per item)

1.0 was withdrawn from App Review (13 Dec 2026, it never reached the queue); 1.1.0 was withdrawn too (13 Dec 2026) for 1.1.1, which adds photos and PDFs in chat and the native tab-bar "+" / scan button on top of 1.1.0's API contract phase 2 (`docs/api-refactor-plan.md`), native buttons everywhere and the attachments card. Order = what users feel most. Each item: what, where, done when.

1. [x] **Theme engine** (1.1). `lib/theme.ts` resolves the shared `$/lib/utils/theme` (base → admin `SYSTEM_CONFIG.THEME` → user `THEME`): System / Light / Dark / AMOLED, dark style for System, 8 accent presets, the user's own web colours applied (Reset). Synced to `user_config` with an account (`lib/theme-sync.ts`), on the phone without. `Appearance.setColorScheme` forces native chrome; nav theme + root view use the palette; text on fills uses `onPrimary` / `onDestructive` / `onColor()`, never `#fff`. Not done: per-token colour editor (web only), Liquid/frosted glass toggle (iOS 26 glass is always on).
       1b. [x] **Forms & shortcuts** (1.1): add sheet with a one-row category picker (searchable grid) and dropdowns for payment method / book; every form sheet keeps the focused field above the keyboard and opens full height; Control Center buttons open the add sheet reliably (cold start too); Shortcuts "Scan Receipt" (photo → server scan → saved + attached). Push: the app side is ready; prod needs `APNS_*` (see Release checklist).
2. [x] **Attachments** on transactions (1.1.0: grouped card, native menus, Choose File): view (signed URL via `/api/attachments/:id/file`), add from camera / Photos / Files (`FtReceipts` in `modules/ft-native`), up to 5 × 10 MB, queued in the outbox with the op (files kept in the app's documents dir), remove. Count badge on rows (`attachmentCount`). Guest: kept as local files, moved on upgrade.
3. [x] **Receipt scan, on-device** (1.1): `/scan` (Home button, add sheet header, `financetracker://scan`, `?source=photos`). VisionKit document camera (edge detection, flattening; up to 4 pages of a long receipt stitched into one) or the system photo picker → `ReceiptKit.swift` in `modules/ft-native`: upright JPEG ≤ 2560 px under Documents/receipts, Vision OCR (`RecognizeDocumentsRequest` on iOS 26+, `RecognizeTextRequest` on 18) → Document AI's word/box shape → shared parser `lib/utils/receipt.ts` + shared guesses `lib/utils/receipt-guess.ts` (`lib/receipt.ts`; works offline and for guests). Apple Intelligence (Foundation Models, iOS 26+, when on) reads the text again; its total/shop/date/category are kept only when the receipt backs them up (`refineWithAI`). Animation: rainbow rim + light sweep while reading, words light up top to bottom, Total/Shop/Date tagged, values fly into the review card (Reduce Motion: fades). Save attaches the photo through the outbox (`attach.add`, uploaded natively by `uploadFile` after the entry's create; the file is found by name if the app container moved; photos of abandoned scans are swept); "Edit details" opens the add sheet with the photo. Tested in the Simulator online and offline → sync (Simulator has no document camera: photo path only; Apple Intelligence works there). Not done: "Read again" on the server (`/api/receipts/scan`, admins only today), the Shortcuts intent still uses the server scan. 1.0.3: sideways/upside-down photos are turned upright first (Vision text at each quarter turn, the photo swings round), photos (not the document camera) auto-crop to the bill (Vision document segmentation, else the text box; glowing outline trace + homography flatten, Undo), and a crop editor (corners/edges, loupe, Auto, Whole photo, Rotate; "Read again" re-reads on the phone).
4. **Split & share, proper**: bill edit/delete (outbox), Shared with me (accept/decline, category sheet with `categoryMatch`), disputes (open/withdraw/resolve), group create/edit/members, person links (create, password, copy, QR), pending claims confirm/dismiss, untag/link a person, UPI QR + copy ID (never a `upi://` link), CSV share sheet.
5. **Chat, proper**: swipe right to reply (RNGH, reveal only), long press → selection mode (multi-select; header bar reply / copy / delete for me / for everyone, like web `useChatUi`), quote tap jumps to original (loads older pages), presence dot + last seen, delivered/seen ticks honouring Chat privacy, typing dots in list rows, image of UPI QR in the strip, Chat privacy settings, keyboard-pinned composer polish.
6. [~] **Transactions page parity** (1.0.3 has: D/W/M/Y/All, Weather-style tick dial, Health-style headline + scrubbable bars + average, comparison, figure tiles, Swift Charts donut (tap to filter), calendar heat map, search, Show expenses/income, day-grouped list; still to do: book switcher, account/event filters, multi-select): day/week/month/year/all periods with the `/api/transactions/summary` card and bar chart, search, filters (category, account, book, event, type), book switcher (header menu like web `book-store.ts`, also on Home), multi-select long press → bulk delete/move book.
7. **Reports & charts**: month/year, categories, trends (Swift Charts via `@expo/ui`); shared report maths with `localApi.summary`.
8. **Recurring, reminders, events, goals**: lists + forms on the same API; recurring shares accept/decline; reminders inbox (`notifications`, read/unread/remove) with the bell; guests get local notifications.
9. **Payment method & book pages**: account detail with transfers (create/edit in outbox), book detail with share links and pending payment claims.
10. **Settings parity**: Dashboard (hero/accounts strip), username change, UPI ID, passkeys list/add/remove, blocked users, sessions/sign out others.
11. **Shared sync package** (`packages/sync`): one outbox/overlay for web + mobile (adapters for storage, notify, online, files).
12. **iPhone extras**: Bank SMS via Shortcuts (`lib/utils/bank-sms.ts`), share extension "scan receipt", interactive Quick Add widget, delta sync mirror, Spotlight, notification actions, StandBy, Focus filters per book, Sign in with Apple, Watch quick add. Android after these.
