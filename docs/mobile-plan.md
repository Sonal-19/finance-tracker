# iOS app plan

Goal: a native iOS app with the same features as the web app. It works fully offline, opens instantly, looks like an iOS 26 app (Liquid Glass) while keeping the tracker's own look, and is submitted early so features can be added gradually.

Rule for every phase: **one implementation of the logic, two shells.** Anything that is not UI (sync, optimistic patches, share maths, receipt parser, reminders, shortcuts, themes) lives in shared TypeScript that both apps import, the way `lib/utils/*` already does. The mobile app adds only native UI and native storage.

---

## 0. Name & brand

**Decided: SpentOwl** (`spentowl.com`, free on 4 Dec 2026; not bought yet). Brand assets live in `brand/` (see `brand/README.md`).

"Finance Tracker" is taken on the App Store. Brief: a global (not India-specific) name that says what the app does, with the bare `.com` free. On 4 Dec 2026 about 300 English names were checked (Verisign RDAP for `.com`, iTunes search on the US store for an app of the same name). Nearly every plain "spend / split / tally / ledger / penny / coin + word" `.com` is taken; these were free:

| Name | Says | Icon idea | App Store |
|---|---|---|---|
| **SpentOwl** — recommended | the wise one who watches what you spent | an owl whose eyes are two coins | no app by that name |
| **SpendFern** | calm money tracking that grows | a fern frond unfurling out of a coin | no app by that name |
| **SplitKite** | splitting, light and easy | a kite split into two colours (income teal / expense orange) | no app by that name |
| **SplitFern** / **SplitGrove** | splitting with your people | leaves split down the midrib | no app by that name |
| **SpendPebble** / **SpendCairn** | small spends stack up | a stack of pebbles | no app by that name |
| **SpentTally** | literally a spending tally | tally marks | no app by that name |
| **CentsBook** | a ledger for every cent | an open book | no app by that name |
| **SpendDen** | your money's home | a den / house shape | no app by that name |

The App Store name can carry a subtitle for search, which spells out the rest: e.g. **"SpentOwl: Expenses & Splits"**.

Rejected: anything already on the store (e.g. "Spend & Split"), `.com`s already taken (Spendly, Ledgerly, Splitly, Tallyup, Pennywise, Evenly, Settleup…), "Tally" alone (trademark), and the India-only names (HisaabSaab etc.) per the brief.

The App Store name is 30 characters max. The bundle ID stays `lol.u4.ft`; the name is only display and marketing.

### Brand kit (after the name is picked)
- Wordmark + mark as hand-written SVG in `packages/brand/` (single source), exported to PNG by a script (`resvg`), never by hand.
- iOS 26 layered icon made in Icon Composer (`assets/app.icon`: background, glyph and glass layers, so iOS renders Default / Dark / Clear / Tinted correctly). Fallback flat PNG for iOS 18–25.
- **Alternate icons** users pick in Settings → App icon (`expo-alternate-app-icons` or a 20-line method in `modules/ft-native`, `setAlternateIconName`): Classic, Midnight (AMOLED), Liquid (glass), Teal/Orange (income/expense colours), Gold coin, Minimal line, Pride/festival seasonals later. Each is an SVG variant of the same mark.
- Same mark reused for: splash, web favicon + PWA icons, widget placeholders, notification icon, App Store screenshots frame.

---

## 1. Foundations

### 1a. Shared sync package (`packages/sync`)
Move the platform-free parts of `apps/web/src/lib/offline/` into a package both apps import:
- `outbox` (op list, temp ids, `realId`, `confirmed`), `optimistic` (patches every cached list/total/balance), `flush` (ordered send, temp → real id mapping, backoff, failed ops, 409 conflict "Use mine / Restore theirs"), `overlayPending`.
- Behind small adapters: `storage` (IndexedDB on web, SQLite on iOS), `notify` (sonner toast vs native toast + `haptic()`), `online` (navigator vs `@react-native-community/netinfo` / `expo-network`), `files` (Blob vs file URI for attachments).
- The chat outbox (`lib/chat/chat-sync.ts`) gets the same treatment in `packages/sync/chat`.
- Both apps must use the **same TanStack Query keys**, so the optimistic patches work unchanged. The mobile `queries.ts` moves to the web's keys.

### 1b. Storage on the device: `expo-sqlite`
One SQLite file, in tables:
- `query_cache`: the persisted TanStack Query cache (`PersistQueryClientProvider` with a SQLite persister, busted per build like `__APP_VERSION__`). This gives "opens with last data offline" on day one, same as web.
- `outbox`, `chat_outbox`, `drafts`: replaces the zustand/IndexedDB stores.
- `kv`: prefs, book switcher, last sync times.
- Phase 2: `txn` mirror (below).
Attachments waiting to upload are files in the app's documents directory, referenced from the outbox op.
Why SQLite over MMKV: transactional writes for the outbox, large data, and later real queries (search, offline reports). Small hot values (theme, prefs) can still be read synchronously from `expo-sqlite/kv-store`.
`claimDevice` / `forgetDevice` wipe the file on logout or user change, same rule as web.

### 1c. Local mirror + delta sync (better than web, phase 2)
The cache only holds what was viewed. To make every screen work offline (any month, search, reports):
- API: `GET /api/sync/changes?since=<cursor>` returns rows changed after the cursor for transactions, transfers, splits, settlements, categories, accounts, books, plus tombstones. Needs a `sync_tombstones` table (table, id, user_id, deleted_at) written on delete, and an `updated_at` index per table.
- App: pulls on launch / foreground / push (silent push "something changed" from the existing `deliver()` path) into SQLite tables; lists, search and period summaries read SQLite first. Reports use the same `countedBookCond` rules, ported as a pure function.
- Widgets/Siri keep reading the App Group snapshot (no second DB in the extension).

### 1d. Theme engine
- Reuse `apps/api/src/lib/utils/theme.ts` (pure): same modes `light / dark / amoled / system`, same tokens, admin defaults and the user's `THEME` from `user_config`. Add `themeNative()` next to `themeCss()` that returns an RN token object.
- Glass: `THEME.GLASS` maps to native Liquid Glass (`expo-glass-effect` `GlassView`, native tab bar, toolbars, sheets) on iOS 26+, blur on 18–25, solid when Reduce Transparency is on. Same rule as web: glass only on floating chrome, never on list rows.
- Colours come only from tokens; income/expense keep the validated teal/orange.

### 1e. Shell & performance
- Navigation: Expo Router `NativeTabs` (real `UITabBarController`, Liquid Glass tab bar with search tab and minimise-on-scroll), native stack headers with large titles, `formSheet` sheets with detents.
- Tabs: Home · Transactions · Split & share · Reports · More (search role). Add (+) stays the floating button / tab accessory.
- Lightweight: Hermes + inline requires (Metro default); heavy screens (chat, scan, charts, crop editor, settings subpages) behind `React.lazy` / route-level lazy so startup only loads Home + the add sheet. Lists with `FlashList`. Images with `expo-image` (cache). No large UI kits; native controls through `@expo/ui` (SwiftUI pickers, menus, toggles, date pickers).
- Startup target: first frame from SQLite cache < 300 ms on a mid iPhone; nothing waits on the network.

---

## 2. Screens (parity with web, iOS-styled)

| Area | Screens | Notes |
|---|---|---|
| Home | hero card (spending / balance), budget, recent, accounts strip | `DASHBOARD` config honoured |
| Transactions | period view (day/week/month/year/all), chart bar per day/month, search, filters, detail, add/edit sheet, attachments | `PeriodSummary` from the same endpoint; drafts kept |
| Payment methods | list, balances, transfers, archive | |
| Books | switcher in header, book page, share links, claims | |
| Categories, Budgets, Goals, Events | lists + sheets | |
| Recurring & Reminders | rules, shared recurring, reminder settings | native `DatePicker` / time wheels |
| Split & share | people, groups, person page, shared with me, disputes, settle up, person links | `computeShares` shared, not reimplemented |
| Chat | rooms list, room, cards, replies, selection mode, typing, ticks | WebSocket + push; inline reply from the notification |
| Reports | month/year, categories, trends | Swift Charts via `@expo/ui` (or a small native view in `ft-native`) |
| Notifications inbox | read/unread, remove | |
| Settings | profile, username, passkeys, UPI, theme + glass, app icon, dashboard, touch & haptics, chat privacy, tagged expenses, blocks, push, **delete account** | delete account is an App Store requirement (API exists) |
| Admin | not in the app; stays on web | |

Gestures follow the web rules: swipe only reveals, long-press opens the native preview + menu, `haptic()` on every confirm.

---

## 3. Scan (camera) — native and better than web

- Capture with **VisionKit document camera** (`VNDocumentCameraViewController` via `ft-native`): live paper-edge detection, auto capture, perspective flatten. This replaces the web's crop guessing on iOS; the web crop editor stays for photos picked from the library.
- **On-device OCR** with Vision (`VNRecognizeTextRequest`, en + hi) converted to the same word/box shape Document AI returns, then the existing pure parser `lib/utils/receipt.ts` runs on the phone. Result: scanning works offline and doesn't use the daily Document AI limit. "Read again (more accurate)" still calls `/api/receipts/scan`.
- Animations (Reanimated 4 + Skia, lazy-loaded): shutter → page lifts and flattens; a light sweep down the bill; each recognised word glows in place; the amount, date and merchant **fly from the bill into their form fields**; haptic tick per field. Respect Reduce Motion (cross-fade only).
- Also: scan from the share sheet (share a photo/PDF into the app) and from a Control Center button.

## 4. AI

Today the only AI feature is receipt reading (Document AI). The planned agent (which shares the chat bubble's floating slot on web) gets on iOS: the same API, a native chat-style sheet, and App Intents so Siri / Apple Intelligence can call it ("how much did I spend on food this month"). Designed once the web agent's API exists.

## 5. iOS surfaces (everything that makes it feel built-in)

Done/built: Spending, Quick Add, Recent widgets; Live Activity; Control Center Add Expense/Income; Siri intents; quick actions; deep links.
Next:
- **Interactive widgets**: log a quick-add category in one tap from the widget (App Intent writes to the API, falls back to a queued op in the App Group that the app flushes).
- **Bank SMS via Shortcuts**: an App Intent "Log from bank message" that takes the SMS text and parses amount/merchant/card. Users add a Shortcuts automation "When I get a message from HDFCBK…". iOS doesn't let apps read SMS; this is the allowed route, and it's big for India.
- Control Center: Scan receipt, Open split.
- Spotlight (`CoreSpotlight`): people, books, recent transactions.
- Share extension: receipts, PDFs, UPI screenshots into a new entry.
- Notification actions: Reply (chat), Mark paid / Settle (reminders), Accept (shared recurring).
- Lock Screen widgets for budget left; StandBy layout.
- Later: Apple Watch quick add, Focus filters per book, App Shortcuts in the Action button.

## 6. App Store submission (ship v1.0 early, then add)

v1.0 = phases 1a, 1b, 1d, 1e + Home, Transactions, add/edit, Payment methods, Categories, Books, Budgets, Settings (incl. delete account), widgets, Live Activity, Siri. Everything else ships as updates.

Checklist:
- App Store Connect record with the chosen name; bundle `lol.u4.ft`; SKU; primary category Finance.
- Privacy policy + support URLs (on the new domain); privacy nutrition labels (email, financial info, photos — linked to user, not used for tracking); `PrivacyInfo.xcprivacy` required-reason APIs (UserDefaults, file timestamps).
- `ITSAppUsesNonExemptEncryption = false` (standard HTTPS only).
- Review demo account on prod with sample data (password login, no OTP needed while registration OTP is off).
- In-app account deletion (exists in API, needs the screen).
- No Sign in with Apple needed (no third-party login), but worth adding later.
- Screenshots 6.9" + 6.5", from the Simulator with seed data; App Preview video optional.
- Build: EAS Build + Submit (or Xcode Archive) → TestFlight internal → external → release. Production APNs environment check in `device_push_tokens`.

## Status (4 Dec 2026)

Done for v1.0: Home, Transactions, add/edit (with book picker), transaction detail, Payment methods, Categories, Books, Budgets (overall + per category), Settings (Manage, app icon, gestures, widgets/Siri, privacy + support links, **Delete account**), the TanStack Query cache persisted to SQLite (`src/lib/cache.ts`, wiped on sign-out), widgets, Live Activity, Control Center, Siri, quick actions. Web `/privacy` and `/support` pages exist for the App Store listing. `app.json` has `usesNonExemptEncryption: false`, a privacy manifest and build number; `eas.json` has development / preview / production profiles.

Also done (moved into v1.0): offline outbox for transactions, bills, payments and chat messages (`src/lib/outbox.ts`, a lighter port of the web's, not yet the shared `packages/sync`); Split & share (people, person page, groups, add/edit bill, settle up, tag by @username, remind via WhatsApp/share sheet); Chat (rooms, room with bill/payment cards, balance strip, replies, delete for me/everyone, typing, ticks, live WebSocket). Not yet on mobile: Shared with me (tagged-user decisions), disputes actions, person share links, group create/edit, presence dots in rooms, swipe-to-reply.

Still open before submitting: no book switcher on Home, a reachable `support@spentowl.com` mailbox, the App Store Connect record + privacy labels, screenshots, a review demo account on prod, and a TestFlight round.

## 7. Order of work

1. Pick name → brand mark SVG → icon set + alternate icons. *(now)*
2. `packages/sync` extraction (web keeps working, tests green) → SQLite storage on iOS → mobile on web query keys.
3. Theme engine + NativeTabs shell + design components.
4. v1.0 screens → TestFlight → **submit**.
5. Split & share + chat (1.1).
6. Scan with VisionKit + on-device OCR + animations (1.2).
7. Delta sync mirror (API endpoint + tombstones) (1.3).
8. Reports/charts, recurring, reminders, goals, events (1.4).
9. More iOS surfaces, bank-SMS intent, Watch (1.5+).
