SpentOwl – notes for App Review (answers to Guideline 2.1)

1. SCREEN RECORDING
Attached to this submission (App Review Information → Attachment), recorded in the iOS Simulator on iOS 27.2 with a demo account. It starts at app launch and shows: onboarding, sign in, Home, creating an event, adding an expense tagged to it, Transactions, Split, a chat with Report and Block (chat is the only user-generated content), and account deletion (Settings → Delete account).

2. PURPOSE AND AUDIENCE
SpentOwl is a personal expense tracker and bill splitter for individuals and families. It solves "where did my money go?" and "who owes whom?": you log income and expenses in seconds (or scan a receipt), see monthly spending against a budget, keep separate books (personal, family, office), group spending for an event such as a trip or a wedding, and split shared bills with friends and settle up. There are no ads, no paid content and no in-app purchases.

3. HOW TO USE IT / DEMO ACCOUNT
- Sign in with the demo account in the Sign-In Information fields (username "appreview").
- Or tap "Start without an account" to use the app fully on the device with no sign-in.
- Add an entry: the + button on Home. Scan a receipt: the receipt icon on Home (camera or photo).
- Events: Settings → Events → Add. While an event is "happening now" it shows on Home and new entries are tagged to it; when no event is running nothing about events is shown.
- Split: the Split tab → add a person → Split a bill. Settle up from the person's page.
- Report or block someone: open a chat → ••• (top right) → Report / Block. Reports reach support@spentowl.com and are reviewed within 24 hours.
- Delete account: Settings → Delete account (removes the account and all its data on our server).

4. EXTERNAL SERVICES
- Our own server at spentowl.com (accounts, sync, splits, chat).
- Apple Push Notification service (reminders, split updates).
- Apple Vision / VisionKit and on-device Foundation Models for receipt scanning: runs on the iPhone; the photo is not uploaded unless the user attaches it to an entry.
- Cloudflare R2 storage for attachments the user chooses to save.
- Sign in with Apple (first on the sign-in screen) and Sign in with Google (Google's page in ASWebAuthenticationSession), both optional. Linking and unlinking: Settings → Connected accounts. Deleting the account revokes the Apple token.
- Passkeys (Sign in with a passkey) via Apple's AuthenticationServices.
No third-party analytics, ads, payment processors or tracking.

5. REGIONAL DIFFERENCES
The app works the same in every region. It is built in India and shows amounts in Indian Rupees by default; nothing in the app is restricted or different by region. The app never moves money: it does not process payments or connect to banks. A "UPI ID" field only shows a QR code/text a friend can copy into their own payment app.

6. REGULATED INDUSTRY
Not applicable: SpentOwl is a record-keeping tool. It does not hold, transfer or invest money, give financial advice, or connect to bank accounts.
