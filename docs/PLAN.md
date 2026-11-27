# Kharcha — Implementation Plan (v1, iOS first)

Status: built (phases 0–6) · 2026-11-18 — see §11
Goal: a minimal, offline expense tracker. Logging an expense must take 1 tap + 1 sentence, or less.

---

## 1. Product scope (v1)

| Tab | What it does |
|---|---|
| **Add** (main) | Voice first (direction B). **Listens automatically** when the app opens — no tap needed. Live transcript on screen. "Type instead" opens a keypad sheet with category chips + note. "Just added" list below. |
| **History** | Recent + all transactions, grouped by day, with day totals. Swipe to delete, tap to edit. Search by note. |
| **Insights** | Month switcher. Total for the month. Spend by category (bar list). Last 6 months trend. |
| Settings (sheet, not a tab) | Manage categories (name + emoji icon). Shortcut / Back Tap setup guide. CSV export. |

Auto-filled fields on every transaction: `id`, `created_at` (now), `updated_at`, `source` (`manual` / `voice` / `shortcut`), `raw_text` (voice transcript, for checking AI accuracy).

**Out of scope for v1** (stated defaults — change if needed): budgets, multiple currencies, income tracking, multiple accounts, cloud sync, Android build, receipts/photos, recurring expenses. Income and recurring expenses were added later in the Plan module (§5d).

---

## 2. Tech stack (versions checked on npm, 2026-11-18)

| Concern | Choice | Why |
|---|---|---|
| Framework | **Expo SDK 58** (`expo@58.0.x`, RN 0.88) with a **dev build** (`npx expo run:ios`), not Expo Go | Voice, on-device AI and App Intents need native code. Expo config plugins keep the native folder reproducible. Android stays one build away. |
| Navigation | `expo-router` 58 (bottom tabs + modal sheets) | File-based routes, deep link `kharcha://record` for free. |
| Storage | **SQLite** via `expo-sqlite` 58 + **Drizzle ORM** (`drizzle-orm@0.45`) with `useLiveQuery` | Insights need `GROUP BY month, category` — SQL does this natively. Live queries refresh lists after writes. Realm is deprecated by MongoDB; MMKV has no queries. |
| Small settings | `expo-sqlite/kv-store` (same DB) | One storage engine only. |
| Speech → text | `expo-speech-recognition` 58 with `requiresOnDeviceRecognition: true`, `interimResults: true`, `continuous: true`, `addsPunctuation: true`, locale `en-IN`, `contextualStrings` = category names + known merchants | On-device, offline, **live partial text while the user speaks**. `contextualStrings` tells the recogniser to expect words like "Swiggy", "Blinkit", "Rapido" — fewer mis-heard merchant names. |
| Transaction extraction | **AI only:** `@react-native-ai/apple` 0.13 (Apple **Foundation Models**, iOS 26+) with structured output. No rule parser. | Accuracy over speed. Guided generation forces valid JSON and limits category to the user's own list. No model download. |
| AI unavailable | No fallback parser. If Apple Intelligence is off or the model is not ready, the app opens the confirm card with the transcript as the note, and the user picks amount + category. | Keeps one code path; target device (iPhone 15 Pro+, iOS 26+) supports the model. |
| Animations / haptics | `react-native-reanimated` 4, `expo-haptics` | Keypad and save feedback. |
| Icons | `lucide-react-native` for UI icons **and** category icons (user picks from a curated set of ~60 line icons + a tint colour) | One calm icon style across the app, as in the mockups. Emoji is the simpler alternative — see open question 8. |
| Lists | `@shopify/flash-list` | History can grow to thousands of rows. |
| Export | `expo-file-system` + `expo-sharing` (CSV) | Backup without a server. |

**Coding rules:** the generic parts of the team React Native rules apply (feature folders, strict TypeScript, `.styles.ts` files, FlashList, no `any`). The Innovapptive-specific parts (Realm gateways, Redux store helpers, `seed.json` i18n, alias barrels) do **not** apply to this personal app. State: local `useState` + Drizzle live queries; no Redux (not needed at this size).

---

## 3. Data model

```sql
CREATE TABLE categories (
  id          TEXT PRIMARY KEY,          -- uuid
  name        TEXT NOT NULL UNIQUE,
  icon        TEXT NOT NULL,             -- lucide icon name, e.g. "utensils"
  tint        TEXT NOT NULL,             -- one of ~8 preset colours
  keywords    TEXT NOT NULL DEFAULT '',  -- comma list sent to the AI as hints: "swiggy,zomato,restaurant"
  description TEXT NOT NULL DEFAULT '',  -- one line for the AI: "restaurants, food delivery, snacks"
  sort_order  INTEGER NOT NULL,
  archived    INTEGER NOT NULL DEFAULT 0, -- soft delete keeps old transactions valid
  created_at  INTEGER NOT NULL
);

CREATE TABLE transactions (
  id           TEXT PRIMARY KEY,
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0), -- ₹500.50 → 50050, no float errors
  category_id  TEXT NOT NULL REFERENCES categories(id),
  note         TEXT NOT NULL DEFAULT '',
  source       TEXT NOT NULL,            -- 'manual' | 'voice' | 'shortcut'
  raw_text     TEXT,                     -- transcript / typed line
  occurred_at  INTEGER NOT NULL,         -- epoch ms; = created_at unless user edits date
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
);
CREATE INDEX idx_tx_occurred ON transactions(occurred_at DESC);
CREATE INDEX idx_tx_category ON transactions(category_id, occurred_at);
```

- Month grouping uses **local time** (`strftime('%Y-%m', occurred_at/1000, 'unixepoch', 'localtime')`), so an expense at 00:30 IST on the 1st lands in the right month.
- Seed categories on first launch: Food, Groceries, Travel, Shopping, Bills, Fun, Health, Other — each with starter keywords (swiggy, zomato, blinkit, zepto, uber, ola, rapido, amazon, flipkart, myntra, netflix, airtel, jio, …).
- Migrations: Drizzle Kit migrations bundled in the app, run on start.
- Backup: iCloud device backup already includes the app's Documents folder (where the DB lives). Plus manual CSV export in Settings.

---

## 4. Voice → transaction pipeline (AI only, accuracy first)

```
 App opens / comes to foreground on Add tab (or via shortcut)
           │  no tap needed
           ▼
 Auto-listen: expo-speech-recognition (on-device, en-IN, live partials,
              contextualStrings = categories + known merchants)
           │  end of speech = 1.2 s with no new words (own timer)
           │  no speech at all for 8 s → stop, show "Tap to talk"
           ▼ transcript: "spent 500 on swiggy"
 Apple Foundation Models  (temperature 0, guided generation)
   schema: { amount_inr: number,
             category: enum(<user's active categories>),
             note: string,            // short, title case: "Swiggy"
             is_expense: boolean,     // false for noise / unrelated speech
             unsure_fields: ("amount"|"category")[] }
   prompt context:
     • each category with its description + keywords
     • 20 most recent (note → category) pairs from the user's own history
     • 10 fixed few-shot examples (Indian amounts: "5k", "1.5 lakh", "five hundred")
           │
           ├─ is_expense && unsure_fields empty && amount > 0
           │      → AUTO-SAVE → haptic → "Saved ₹500 · Food · Swiggy  [Undo]" (4 s)
           │      → keep listening for the next expense (8 s idle → stop)
           │
           └─ otherwise → confirm card: "₹500 · Food · Swiggy"  [Save]  (tap any part to edit)
```

- **Why AI only:** the model sees the whole sentence plus the user's own history, so it handles phrasing that rules miss ("paid the maid 2k", "uber back home 240"). Latency target: < 1.5 s from end of speech to save on iPhone 15 Pro.
- **Accuracy levers**, in order: (1) `contextualStrings` so speech-to-text spells merchants right, (2) category descriptions + keywords in the prompt, (3) user history as examples, (4) enum-constrained category, (5) `unsure_fields` so the model can ask instead of guess.
- **Learning:** every saved or edited expense updates the history used in the prompt (the 20 most recent distinct notes; the newest category for a note wins). In v1, corrections are not weighted more than other entries.
- **Model check:** a prompt-eval script runs ~60 Indian expense phrases through the model on device and reports accuracy per field. Run it after every prompt change. Target: ≥ 95 % amount, ≥ 90 % category.
- **AI unavailable** (Apple Intelligence off, model downloading): show the confirm card with the transcript as the note. Show a one-time hint to turn on Apple Intelligence.
- The typed "Type instead" path uses the keypad sheet and does not call the model.

### Auto-listen rules

| Situation | Behaviour |
|---|---|
| App launched by shortcut / Back Tap | Opens on Add tab and listens at once (`kharcha://record?src=shortcut`) |
| App opened from home screen or brought to foreground | Add tab listens at once |
| User switches to History / Insights, or app goes to background | Stop listening immediately |
| No speech for 8 s | Stop; show "Tap to talk" (saves battery, removes mic indicator) |
| After an auto-save | Keep listening 8 s for another expense, then stop |
| Mic or speech permission not given yet | First launch shows one screen explaining why, then the system prompts |

iOS shows the orange mic indicator while listening — this is expected and tells the user the app is listening. The UI also shows a clear "Listening" state with a Pause button.

---

## 5. iOS shortcut (Back Tap / Action Button / Siri)

What the app **can** do and what the **user** must do:

1. **App Intent "Log Expense"** (Swift, added to the main app target by a small local Expo config plugin) registered through `AppShortcutsProvider`. It appears in the Shortcuts app with no user setup, and works with Siri ("Log expense in Kharcha") and the Action Button.
2. The intent opens the app on the **Add tab**, already listening (no tap). It uses `supportedModes = .foreground` (iOS opens the app) and writes a time stamp to `UserDefaults` (`kharcha.shortcutRequestedAt`); React Native reads it through `Settings`, closes any open sheet and goes to the Add tab (`src/features/shortcut/`). An `OpenURLIntent` with `kharcha://record` was tried first, but iOS refuses custom schemes there on a device ("URL scheme 'kharcha' is unsupported"); it accepts only universal links.
3. **Fallback with zero native code:** the user creates a Shortcut with one "Open URL → `kharcha://record`" action.
4. **Back Tap cannot be set by any app.** The user sets it once: Settings → Accessibility → Touch → Back Tap → Double Tap → *Log Expense*. The app shows a 3-step guide screen with a button that opens Settings.

Permissions in `app.json`: `NSMicrophoneUsageDescription`, `NSSpeechRecognitionUsageDescription`.

---

## 5a. Bank SMS → expense (added 2026-11-19)

iOS does not let apps read SMS. The user sets up a Shortcuts personal automation once for each of "spent", "sent" and "debited" (Message › Message Contains "spent" › Run Immediately › action **Read Bank SMS** with Shortcut Input). "debited" alone caught 1 of 6 real SMS (RBL, IDFC, HSBC, HDFC, Axis, SBI); the three words catch all 6 if Shortcuts ignores case (not tested). Guide: Settings › Bank SMS.

1. **Queue, no AI (Swift).** `AddBankMessageIntent` (`supportedModes = .background`) appends the text to a UserDefaults queue (`BankMessageQueue.swift`, key `kharcha.bankMessages`, growing `seq`). It never opens the app and never fails on the model. Swift owns the queue key; JS owns `kharcha.bankMessagesProcessedSeq`, so neither overwrites the other. Max 200 messages, 1000 characters each.
2. **Read on next open (JS).** `useBankMessages` (tabs layout) runs when the app is active: on launch, on each return to the foreground, and when the queue changes while open. Each SMS goes through the same model path as voice, with its own prompt (`sms-prompt.ts`) and `isExpense` description, oldest first; the marker moves after each SMS.
3. **Decision.** Clear → saved with source `sms` and the time the SMS arrived, with one Undo toast for the batch. Unclear or model failure → `sms_reviews` table → "N bank SMS to check" banner on the Add tab → confirm card with **Skip**. Not an expense (credit, OTP, refund, reminder, declined, card bill payment, ATM, self transfer, offers) → dropped. The same SMS text twice is skipped.
4. **Accuracy** (Mac model, `tools/eval/run-eval.sh sms`, 38 SMS from 12 banks/cards): amount 22/22, expense-or-not 38/38, category 21/22 (BookMyShow → Shopping), median 2.0 s. An `isExpense` description that said "paid" dropped expense-or-not to 35/38 (card bill payment and ATM counted), so it lists only what is not an expense.
5. **Schema v2** copies `transactions` to allow source `sms` and adds `sms_reviews`.

Why not run the model inside the intent: one AI pipeline (no Swift copy of the prompt), testable here (the simulator cannot run Apple's model), and a queued SMS survives a busy or missing model. Cost: the expense appears when the app is next opened.

---

## 5b. Activities (added 2026-11-27, behind a feature flag)

An **activity** is what money was spent *for*, across categories: a trip, a temple visit, a fitness goal, a wedding. A category answers "what kind of spend"; an activity answers "for what". An expense has one category and zero or one activity.

**Flag.** Settings › Kharcha Plus · Preview › Activities (off by default). The flag lives in the `app_settings` table (`feature.activities`), read through `isFeatureOn(Feature.Activities)` / `useFeature`. To sell it later, change only `isFeatureOn` (entitlement check). **Off** hides every surface (tab, entry pill, History meta, AI field, ongoing tagging, Settings row) but keeps all data; turning it on again brings everything back. CSV export always has an Activity column.

| Surface | Behaviour |
|---|---|
| Settings › Manage activities | List (open, then Done). Add / edit / delete. Same editor as below. |
| Editor (root modal `/activity-editor`) | Name, colour, icon, AI hint (description), optional budget, "Add new expenses here", Mark as done / Open again, Delete. |
| Activities tab (hidden when off) | Cards: total, "12 expenses · 3 Dec – 7 Dec", budget bar, ongoing badge. Empty state with templates: Trip, Temple visit, Fitness, Wedding. |
| Activity detail (`/activity?id=`) | All-time total, budget, ongoing switch, **by category** bars (tap one to filter the list), expense list → edit. |
| Expense sheet | Activity pill next to the date pill → action sheet: open activities, No activity, New activity… (name prompt, created in place). |
| Add tab | A "Goa Trip ×" pill in the header row while an activity is ongoing (tap → activity, × stops it, with Undo). It sits in the header so the voice area keeps its height. |
| History | Row meta "Food · Goa Trip · 9:40 am"; search also matches the activity name (only while the flag is on). |

**Voice / AI.** When the flag is on and open activities exist, the schema gets one more field, **last**: `activity: enum(<open activity names>, "None")`, and the prompt gets an Activities section after the categories. With no activities the prompt and schema are byte-for-byte the measured v1 ones. The activity never blocks auto-save: an unknown or missing activity is just none. Precedence: the activity the sentence names → the ongoing activity → none. Bank SMS: the AI does not pick an activity; the ongoing one applies only if the SMS arrived after the activity started. Eval: `tools/eval/run-eval.sh activity` (28 phrases, 4 sample activities) and `run-eval.sh activity phrases.json` (the 60 v1 phrases must stay "None" and keep their amount/category accuracy). **Result (Mac model, 2026-11-27):** activity set — activity 28/28, amount 28/28, category 27/28, no false activity; v1 phrases with the activity field — amount 55/55, category 55/55, activity 57/58 (one false positive: "irctc train ticket" → Tirupati Visit), median 2.0–2.3 s. Two phrases failed once with a model service error (`ModelManagerError 1041`); on a re-run both passed, and "gym fees 2000" went to Fitness, which is right for that sample (its description names gym). The simulator stand-in returns no activity, so the simulator tests the ongoing path only.

**Delete vs done.** *Done* keeps the activity and its totals, and removes it from pickers and the AI (a finished trip). *Delete* removes the activity; its expenses stay, with no activity. "None" is a reserved name; names are unique without regard to case.

**Extras chosen (each can be removed on its own):**
1. **Ongoing activity** ("Add new expenses here"): one at a time; every new expense joins it until stopped. Best for trips, where most spends belong to the trip but the sentence does not say so.
2. **Budget** per activity with a progress bar and "₹7,600 left / ₹2,000 over".
3. **Done** state, so old trips leave pickers but keep their story.
4. **Templates** on the empty tab and **quick create** from the expense sheet.
5. **Category filter** inside an activity.

**Schema v3**: `activities` table, `transactions.activity_id` (NULL, `ON DELETE SET NULL`, index with `occurred_at`), `app_settings` key/value table.

**Later (paid plan ideas):** date-range activities that switch on and off by themselves, per-day spend for trips, split an activity's cost with friends, share an activity summary as an image.

---

## 5c. Payment methods (added 2026-11-27)

**Problem.** Family and friends often ask the user for card details to buy something. The user types them again each time. Kharcha keeps cards, bank accounts and UPI IDs in one safe place, shares them on WhatsApp in two taps, and records how each expense was paid with no extra step.

**Decisions (user, 2026-11-27).** CVV is stored and always shared. Face ID only to reveal, copy or share (lists show "•••• 4321" with no prompt). Auto-detect from bank SMS digits and from the voice sentence; otherwise the default from Settings. Attachments: photos (card, QR code) and PDFs. Not behind a feature flag.

| Surface | Behaviour |
|---|---|
| Settings › Payment methods | Wallet: cards drawn as real cards (issuer, •••• 4321, name, expiry, network mark, colour), then accounts, UPI and Cash as rows. Empty state with four "add" tiles. "Default payment" row. |
| Editor (root modal `/payment-method-editor`) | Credit · Debit · Bank · UPI segments; a live card preview updates while typing. Bank chips set a brand-like colour. Network found from the first digits (Visa, Mastercard, RuPay, Amex, Diners, Discover), Luhn warning, MM/YY, IFSC and UPI ID checks. Name in Kharcha (suggested: "HDFC Bank Credit Card"). "Default for new expenses" (on for the first method). |
| Detail (`/settings/payment-method`) | Tap the card → Face ID → full number and CVV fade in for 60 s; hidden again on blur and when the app leaves the foreground (no number in the app switcher). Tap a field to copy (Face ID for secret fields). **Share on WhatsApp** opens WhatsApp with the text typed in (`whatsapp://send?text=`); the second button opens the share sheet. Attachments grid: photos covered (lock icon) until Face ID; tap → Share… / Delete. Delete: removes Keychain item and files; a method that expenses use is archived, so Insights keeps its name. |
| Expense sheet | "Paid with" pill next to the date (and activity) pill → action sheet: methods, Not set, Add a card, account or UPI… |
| Insights | "By payment method" bars, with a "Not set" row so the rows add up to the month total. Shown once any expense of the month has a method. |
| History / CSV | Row meta "Food · 9:40 am · HDFC Regalia" (the name last, so a long one is cut, not the time). CSV column "Paid with" (the name only, never a number). |

**Storage.** SQLite `payment_methods` keeps what is not secret (kind, label, issuer, holder, `last4`, network, expiry, IFSC, UPI ID, tint). The full number and the CVV are one iOS Keychain item per method (`expo-secure-store`, key `payment.<id>`, `WHEN_UNLOCKED`). Face ID is asked by the app (`expo-local-authentication`), not by SecureStore's `requireAuthentication`, because a change to the enrolled faces makes those items unreadable. With no Face ID, Touch ID or passcode on the phone, nothing is asked. Attachments are files in `Documents/payment-attachments/<method id>/`; the database keeps the path relative to Documents. They are in the iCloud device backup like the database; Keychain items may not move to a new iPhone, so the detail screen says when a number is missing and asks for it again.

**Which method an expense gets.** Precedence: the method the input names → the default → none. Editing an expense never applies the default.
- **Bank SMS:** no AI. `smsCardDigits` finds "Card XX9876", "A/c **3344", "card ending 4455", "Amex … ending 31004" (last 4 of 5); `matchSmsPaymentMethod` uses a saved card or account only when exactly one matches. An SMS whose digits match no saved method gets **no** method (it names a card the user has not saved, so the default would be wrong); only an SMS with no digits gets the default. Unit test: every debit SMS in `tools/eval/bank-sms.json` that shows digits gives digits. Unclear SMS keep the match in `sms_reviews.payment_method_id`.
- **Voice:** when the user has saved a method other than Cash, the schema gets `paymentMethod: enum(<labels>, "None")`, **after** `activity`, and the prompt gets a "Payment methods" section (before the Activities section). With only Cash, the prompt and schema are byte-for-byte the measured ones. A code guard (`sentenceNamesPayment`) drops a method unless the sentence says a payment word (card, cash, UPI, GPay, account, NEFT…) or a word of the method's name or description (its bank, "regalia") that is not also the merchant in the note (so "amazon 2499" does not pick an "Amazon Pay ICICI" card). The save toast names the method when it is not the default, so a wrong pick is seen at once. Links to `/payment-method-editor` go to the payment list instead (`system-path.ts`): the editor reads the Keychain, and only the detail screen asks for Face ID.

**Eval (Mac model, 2026-11-27, `tools/eval/run-eval.sh payment|payment-activity`, 6 sample methods).**

| Run | Amount | Category | Payment | Activity | Median |
|---|---|---|---|---|---|
| payment set (30 phrases) | 29/29 | 29/29 | 29/29, 0 false | – | 2.0 s |
| v1 phrases with the payment field | 57/57 | 57/57 | 53/57 model; **57/57 after the guard** (4 false picks, like "airtel recharge 299" → Axis Ace, had no payment word) | – | 2.0 s |
| payment set + activities | 29/29 | 29/29 | 28/29 ("on my credit card" with two credit cards → Regalia) | 28/30 ("gym fees" → Fitness, which its description names; "haircut paid cash" → Fitness) | 2.2 s |
| activity set + payment methods | 28/28 | 27/28 | 28/28, 0 false | 28/28 | 2.2 s |

With the Activities section before the Payment section, the activity set fell to 26/28 ("flight to delhi" → Tirupati Visit, "doctor visit" → Fitness), so payments come first.

**Schema v4**: `payment_methods` (unique active label, `None` reserved, seeded with Cash), `payment_attachments`, `transactions.payment_method_id` and `sms_reviews.payment_method_id` (NULL, `ON DELETE SET NULL`), default in `app_settings` (`payment.default`).

**New native modules** (need a new dev build): `expo-secure-store`, `expo-local-authentication`, `expo-image-picker`, `expo-document-picker`, `expo-clipboard`. `app.json`: Face ID, camera and photo texts through the plugins (the image picker plugin also writes the microphone text, so it gets the speech text), `LSApplicationQueriesSchemes: ["whatsapp"]`.

**Limits.** WhatsApp receives the text; files go one at a time through the share sheet (iOS share APIs send one file, and WhatsApp drops the text when a file comes with it). iOS has no clipboard expiry, so copied numbers stay on the clipboard until something else is copied. The simulator has no Face ID enrolled, so it shows numbers without a prompt; the prompt needs the iPhone.

---

## 5d. Plan: recurring payments, future expenses, free to spend (added 2026-11-27, behind a feature flag)

**Problem.** EMIs, rent, bills and big costs ahead (a trip, fees) are not visible when the user spends, so the money that looks free is not, and costs pile up. Plan takes them out of income first and shows one number: **free to spend** in this plan month.

**Decisions (user, 2026-11-27).** Monthly plan (no bank balances). Recurring payments **auto-log** on the due date and a matching bank SMS marks them paid. Future expenses are **spread** in equal parts until their date. **Payday to payday** months. **Local notifications.** Card bill amount **from card spends** (the user can type the real one). Loan or account number in the **Keychain, Face ID** to reveal. **Behind a flag:** Settings › Expenses › Plan (off by default, a preview like Activities and Split).

**The rule** (`src/features/plan/plan-math.ts`, unit-tested):

```
free = income − recurring − set aside − spent − card bill gap
```

| Part | How it counts |
|---|---|
| Plan month | From the salary day to the day before the next one (day 31 → last day of short months). No salary → calendar month. |
| Income | Monthly incomes on their day in the month, one-time incomes on their date. |
| Recurring | Every due date in the month, **paid or not**, at the planned amount or the logged one. Skipped ones do not count. An expense linked to a due date is **not** counted again in "spent". |
| Set aside | Each open future expense: amount ÷ plan months from when it was saved to its date; whole rupees, the last part takes the rest. An edit keeps what was set aside before this month and spreads the rest again. "Done" stops it. |
| Spent | `SPEND_EXPR` (the user's share) of the month's expenses, minus linked ones. Expenses that pay a future expense (logged from it, or in its linked activity) are covered by its parts up to its amount; more than that counts as spending. |
| Card bills | Card spends already count when they happen, so a card bill is **never** subtracted again (bank SMS already drops "card bill payment"). The timeline shows each bill from logged spends in its cycle; a typed bill amount above the logged spends adds only the gap. |

**Auto-log and SMS.** iOS runs no code on a due date, so `catchUpRecurring` runs on each app open and right after a payment is saved (`usePlanUpkeep` in the tabs layout, `runPlanUpkeep`). For each due date of the last 45 days (and of the current plan month) that nothing paid yet, in this order:

1. **An expense already saved for it** becomes its payment (a bank SMS saved before Plan was on, or a spoken "rent 20000"): the same amount within ±3 days (a changing bill: 0.5–2× its estimate, same account and category), an account that does not contradict the payment's own, **and** the same category or the same account. The amount alone is not enough, because round amounts are common.
2. **A date before the payment was saved** (`tracked_from`) counts as paid outside Kharcha, with no expense. So a payment added on the 6th does not count the 5th as unpaid.
3. **A fixed amount with "Add to my expenses"** is logged with its own name, category and account, at 9 am on its date, with one Undo toast. Undo deletes the expense and marks the date "manual", so it is not logged again.

Editing a payment's schedule moves `tracked_from` to today, so the new dates are not logged a second time. A plan-only payment (SIP) with no match counts as paid once its date passes.

In `processBankMessages`, after the model reads an SMS that is not dropped, `matchRecurringSms` looks for a due date ±3 days with the same amount (a changing bill: same account, same category, 0.5–2×). The account comes **only from the SMS digits**, never the default payment method, so a default card does not hide an EMI paid from a bank account. Both orders work: SMS first → the due date is paid with the SMS expense, and the auto-log skips it; auto-log first → the SMS is dropped as a duplicate. A plan-only payment is marked paid with no expense. The Undo of an SMS batch also puts the due date back to "waits for a tap". The voice and SMS prompts are unchanged.

**Reminders.** `expo-notifications`, local only (`enableRemoteNotifications: false`, no push entitlement). iOS keeps at most 64 pending notifications per app, so the next 45 days (max 50) are scheduled again on each app open and after each plan edit: recurring payments N days before (Off / on the day / 1, 2, 3 days / 1 week), future expenses a week before, card bills 3 days before. A tap opens the payment. Permission is asked when the user first saves a reminder; when it was refused, the editor says so under REMIND ME and links to Settings.

| Surface | Behaviour |
|---|---|
| Insights › Plan (the switch is hidden when Plan is off) | Insights has a sticky **Spent / Plan** switch (spring thumb, haptic, remembers the last view; `/insights?view=plan` opens Plan) and a "+" for new plan items. The Plan view starts with the **money flow**: free to spend (rolls to the new value), "≈ ₹615 a day · 22 days to payday", then income, EMIs and bills, set aside and day-to-day spending as waterfall bars, and what is free. The number and the bars show their values at once and move only when a value changes (see §10 Motion). A tap on a step scrolls to its list; "Day-to-day" switches to Spent. The Spent view (the old Insights) shows how much of the month is EMIs and bills, so its total matches the flow. Setup steps until salary, one payment and one future expense exist. **Coming up** (next 5 weeks, plus earlier dates of this month still waiting for "Mark paid"): payments with Paid / Mark paid / In 3 days, income, future dates, card bills (tap → enter the real bill amount, or go back to logged spends); touch and hold a payment → Mark paid, Skip this time, Not paid. **Next 6 months**: bars of promised money, spending (usual spend from the last 3 plan months) and what is left; tap a month for its numbers. Lists: recurring (monthly total, loan progress bar), saving for (progress rings), income. Empty state with 10 templates. |
| Recurring editor (`/recurring-editor`) | Name, amount, "changes each time", type chips (defaults icon, colour, category, auto-log: an investment is plan-only), monthly / quarterly / half-yearly / yearly, next due (loan: first EMI + total EMIs → "Ends Mar 2043 · 38 paid, 202 left"), paid from, add to my expenses + category, remind me, details (lender, loan or account number, loan amount, interest rate, customer care, email, note), icon and colour. |
| Recurring detail (`/recurring`) | Amount, schedule, next date, "Logs itself / One-tap log / Plan only". Loan card: paid of total, EMIs left, left to repay (reducing-balance formula), last payment, rate, total interest. Details: tap the number → Face ID → copied; tap customer care → call. Share on WhatsApp / share sheet (Face ID first when a number is saved). Payment history with actions. |
| Future expense editor / detail | Amount, date, live "₹15,000 a month" plan, linked activity (Activities on), category for its payments, icon, colour. Detail: progress ring, still to set aside, spent on it, "Log a payment for it" (amount prompt), Mark as done. |
| Income editor | Monthly (day grid) or once (date), "This is my salary" (one only; it sets the plan month). |

**Schema v8** (`addPlan`): `incomes`, `recurring_payments`, `recurring_occurrences` (PK recurring + due date; status paid / skipped / manual; `transaction_id` unique, `ON DELETE SET NULL`), `future_expenses`, `card_bill_amounts`, and `transactions.future_expense_id` (added in place). The transactions table is **not** copied: with foreign keys on inside the migration transaction, `DROP TABLE transactions` would delete every split share (test: "keeps split shares").

**Tabs.** Plan is a view inside Insights, not a tab, so Add, History, Insights, Activities and Split always fit with no "More" list (2026-11-27, user choice: the switch layout of three drawn options).

**New native module** (needs a new dev build): `expo-notifications`.

**Not verifiable in the simulator:** Face ID prompts (none enrolled), real bank SMS, notifications firing at 9 am on a future day. Unit tests cover the math, the auto-log, Undo, both SMS orders, a payment added mid-month, and a same-amount expense of another kind. Checked in the simulator (iPhone 17 Pro, 27 Nov 2026): empty state, salary, Home Loan EMI auto-logged once (free to spend ₹1,20,000 − ₹42,000 − ₹15,000 − ₹4,995 = ₹58,005; "spent" matched a SQL check), trip plan ₹15,000 × 4, forecast, loan card (25 of 240 paid), dark mode.

**Later ideas:** a home-screen widget with the free-to-spend number; "can I afford ₹X?" by voice; bank balance check against the plan; carry over last month's left or over amount.

---

## 5e. Plan: learn from corrections, richer category context (planned 2026-11-27; A–F built, text feedback through the model not built)

**Goal.** When the user corrects a category ("Salon" saved in Other, changed to Personal Care), or says a rule in words, the next "salon" expense goes to Personal Care with no confirm card.

**What already works.** `recentNoteExamples` sends the newest 20 distinct notes with their category, ordered by `updated_at`, so an edited category already shows as `Salon → Personal Care` in the next prompt. Gaps: the correction drops out after 20 newer distinct notes; it helps only the exact same note ("Looks Salon" gets nothing); a correction has the same weight as any entry; the user cannot state a rule. The category `description` field is already free text sent to the model, but 120 characters is too short.

**Decision (user, 2026-11-27).** Expand the existing `description` field. No second free-text field (same meaning, more tokens).

**A. Storage — `category_rules`.** Columns: `id`, `term` (lowercase, trimmed, e.g. "salon"), `category_id` (not the name, so a rename keeps the rule), `source` (`correction` | `text`), `created_at`, `updated_at`. Unique active `term`; a new rule for the same term replaces the old one. Rules whose category is archived are not used. New migration in `src/db/migrations.ts`; `src/db/testing/memory-db.ts` follows.

**B. Capture (built 2026-11-27).** Decision (user, 2026-11-27): **always learn, no prompt**; a wrong rule is deleted in Settings. `learnFromCorrection` (`src/features/entry/learn-correction.ts`) saves the note as a rule (source `correction`) when the saved category differs from the first one:
- Confirm card (voice, shortcut, SMS review): the AI's `params.categoryId` (or none) differs from the saved one.
- Edit of any saved expense: `existing.categoryId !== form.categoryId` in `persist()` (`entry.screen.tsx`).
- A new expense typed by hand teaches nothing. An empty note teaches nothing. A later change of the same note replaces the rule, so a one-off (a Swiggy order for a party → Fun) is fixed by changing it back or deleting the rule.
- Text feedback, step 1 (built): Settings › AI rules › Add asks for a word, then a category (source `text`). Step 2 (optional, not built): a free-text box; a model call with schema `{ term, category: z.enum(names) }` turns "salon expenses go under personal care" into a rule, with a preview card.

**C. Rules in code first (built 2026-11-27).** After the model answers, `decideExtraction` looks for each rule term as whole words, in order, in the sentence **or the model's note** (so a rule saved from the note "Uber Home" fires on "uber back home 240", and "Looks Salon" is found in an SMS whose UPI ID is "lookssalon@okaxis"). A match sets the category and clears `categoryUnsure`; a rule beats the model. Two matches: the longer term wins; same length with different categories → Confirm with the model's category. A rule never fixes a missing amount, a sentence with no number, or a non-expense. `runExtraction` and `process-bank-messages.ts` pass `ruleHints()`. No prompt tokens; follows "code checks the model". Later idea: apply rules also when the model fails (`fallbackOutcome`, SMS `catch`), so the confirm card has a category with Apple Intelligence off.

**D. Rules in the prompt (built 2026-11-27, voice only).** `ruleSection` in `prompt.ts` adds "The user's rules (words → category). Use a rule's category only when the sentence has all of its words:" with `- term → Category` lines, newest first, at most 30 (`MAX_RULES_IN_PROMPT`), after the split section and before "The user's past entries". Sent only when a rule exists. The schema does not change. The bank SMS prompt gets no rules section (its measured prompt stays as it is); SMS still gets step C. The first wording ("When the sentence has the word, always use that category") put "zepto 650" in Food because of the rule "zepto cafe → Food"; "all of its words" fixed it.

**E. Category context (built 2026-11-27).** The existing `description` field (user decision: no second field): limit 120 → 250 characters, multiline, label "TELL THE AI WHAT GOES HERE", placeholder "What goes here, and what does not. E.g. haircuts, salon, spa, grooming. Not gym, that is Health." `describeCategory` puts a description with line breaks on one line. `exclusionRule` adds "A category description can say what does not belong to it ("Not ..."). Follow it." only when a description has the word "not", so the default categories keep the measured prompt.

**F. Settings › AI rules (built 2026-11-27).** Row under Categories with the rule count. The screen lists rules newest first (word, category, an icon for learned or typed); tap a rule → Change category or Delete rule; Add in the header. Required: a wrong rule miscategorises every later match. Checked in the simulator: confirm-card correction, edit correction, add, delete, empty state.

**Token budget (measured 2026-11-27, `tokenCount(for:)` on this Mac).** Apple TN3193 gives 4,096 tokens per session on iOS 26; this Mac's model (macOS 27) reports `contextSize` 8,192, so the iPhone limit may be higher on iOS 27. Instructions, prompt, schema and answer all count. `instructions.txt` = 1,118 tokens; `all-instructions.txt` (every optional section) = 1,537. Worst case with this change (8 categories with 250-character descriptions, 30 rules of 60 characters, 20 history lines, activities, payment methods and split) = 9,810 characters = **2,582 tokens**, plus about 400 for schema, prompt and answer: about 3,000 of 4,096. Each extra category with a full description adds about 70 tokens. If the context overflows, every extraction fails and goes to the confirm card. Not built: a guard that drops history lines when the prompt is too long.

**Eval (Mac model, 2026-11-27).** `build-instructions.js` also writes `corrections-instructions.txt` (default categories + a user "Personal Care" category with a "Not gym or doctor" description, no keywords, and 4 rules: zepto cafe → Food, maid → Bills, dmart → Shopping, salon → Personal Care) and `corrections-baseline-instructions.txt` (same categories, no rules). `run-eval.sh corrections|corrections-baseline` runs `tools/eval/corrections.json` (19 samples: rule words, near words, "Not ..." checks, controls, one non-expense). These numbers are the model alone; step C fixes exact rule words afterwards.

| Run | Amount | Category | Expense? | Misses |
|---|---|---|---|---|
| no rules | 17/17 | 14/17 | 18/19 | "paid the maid", "house help salary" → Other; "cult membership" → Other; "dmart 1200" model error |
| rules, first wording | 18/18 | 16/18 | 19/19 | "zepto 650" → Food (rule spill); "cult membership" → Other |
| rules, "all of its words" (shipped) | 18/18 | 17/18 | 19/19 | "cult membership" → Other (also without rules) |

The seven existing instruction files (`instructions.txt`, `sms-`, `activity-`, `payment-`, `payment-activity-`, `split-`, `all-instructions.txt`) are byte-for-byte the same after this change, so their measured scores still hold for a user with no rules and no "not" in a description. Voice baseline the same day: amount 56/56, category 55/56 ("metro card recharge" → Bills), 1 model error. The full phrase set (`run-eval.sh corrections phrases.json`, the rules prompt with Personal Care) gives amount 57/57, category 56/57 (only "metro card recharge", as in the baseline), expense 60/60: the rules do not leak into normal phrases. "cult membership" → Other also happens with the default prompt (`voice` mode), so it is older than this change. Not measured: the rules section together with activities, payment methods and split (the `all` prompt with rules). Not measured: the trap "bought a salon chair on amazon"; step C puts it in Personal Care when a "salon" rule exists (a known limit; the user can change it, which updates the rule).

**Build order.** 1) table, migration, repo + unit tests; 2) step C in `decideExtraction` and the SMS path + tests in `extraction.test.ts`; 3) correction toast and the AI rules screen; 4) prompt section and longer descriptions + evals; 5) optional text feedback through the model.

---

## 5f. Daily summary notification (added 2026-11-27)

**Goal.** Each night (default 10:00 pm, set in Settings › Daily summary), one notification shows what the user logged that day, so a forgotten expense gets added the same day.

**Decisions (user, 2026-11-27).** Offer it after the first expense. Text: total + the three largest items. A tap opens History (today is at the top). A day with nothing logged gets a nudge.

| Case | Title | Body | Tap opens |
|---|---|---|---|
| Expenses logged | Today · ₹1,280 · 4 expenses | Swiggy ₹640 · Uber ₹400 · Blinkit ₹200 +1 more. Missed one? Tap to check. | History |
| Nothing logged | Nothing logged today | Spent anything? Tap and say it. | Add tab (listens) |

- **Totals match History:** `daySpends` uses the same local-day rule and the user's share of a split. An expense linked to a recurring due date (EMI, rent) counts in the total but is listed only when there is no day-to-day spend, because the list is there to jog the memory. Notes over 18 characters are cut with "…".
- **Scheduling** (`src/features/daily-summary/`): iOS shows the text a local notification had when it was scheduled, and Kharcha has no server. So the app schedules one DATE notification per day for the next 7 days (`daily.YYYY-MM-DD`; with up to 50 plan reminders this stays under iOS's 64). Today gets the real summary; later days get the nudge text, replaced when the app opens on that day. It schedules again 0.8 s after any database write and on each return to the foreground; it skips the work when nothing changed.
- **Off until chosen.** Nothing is sent until the user taps **Turn on** on the Add-tab card or turns it on in Settings, even when Plan already has notification permission. **Not now** turns it off and hides the card for good. The card shows the real notification for today, and "Just added" shrinks to one row while it shows so the voice panel keeps its room. When notifications are refused, the card hides and Settings links to iOS Settings.
- **Limit:** bank SMS that wait in the Shortcut queue are not in the summary until the app opens. On a day with only such SMS, the nudge says "Nothing logged today".

**Checked in the simulator** (iPhone 17 Pro, 27 Nov 2026): blocked state in Settings, the card and its toast, the notification firing on the home screen with ₹46,670 · 8 expenses (same as History's TODAY), a tap on the banner with the app open going to History, Settings with the time picker. Not checked: a tap from the lock screen or Notification Center (the simulator ignored those taps), a real night at 10 pm on a device.

---

## 6. Folder structure

```
kharcha/
  app/                       # expo-router routes (thin)
    (tabs)/index.tsx         # Add
    (tabs)/history.tsx
    (tabs)/insights.tsx
    confirm.tsx              # confirm card sheet (only when AI is unsure)
    settings/…               # categories, shortcut guide, export
  src/
    features/
      add/      components/ hooks/ utils/
      voice/    hooks/use-voice-capture.hook.ts
      extract/  ai-extractor.ts  prompt.ts  schema.ts  eval/phrases.json  eval/run-eval.ts
      history/  …
      insights/ …
      categories/ …
    db/        schema.ts  client.ts  migrations/  seed.ts  queries/*.ts
    shared/    styles/tokens.ts  utils/money.ts  utils/date.ts  components/
  plugins/     with-app-intents.js  ios/LogExpenseIntent.swift
  docs/        PLAN.md
```

---

## 7. Phases

Each phase ends with something you can run on the iPhone.

| # | Phase | Done when (verify) |
|---|---|---|
| 0 | **Setup** — Expo 58 app, TypeScript strict, ESLint, expo-router tabs, dev build on simulator + your iPhone | App opens on device with 3 empty tabs |
| 1 | **Data layer** — Drizzle schema, migrations, seed categories, money/date utils | Unit tests pass for insert, month grouping across IST midnight, paise formatting |
| 2 | **Add tab** — keypad, category chips (sorted by use + time of day), note, save, undo toast, haptics | A manual expense saves in ≤ 3 taps; appears in DB |
| 3 | **History + Insights** — FlashList grouped by day, edit/delete; month totals, category bars, 6-month trend | 1,000 seeded rows scroll at 60 fps; totals match SQL check |
| 4 | **Voice** — auto-listen on open, live text, end-of-speech timer, Foundation Models extraction, auto-save + undo, confirm card, prompt-eval script | Eval on device: ≥ 95 % amount, ≥ 90 % category over 60 phrases; open app → say "spent 500 on swiggy" → saved as ₹500 · Food · Swiggy with zero taps |
| 5 | **Shortcut** — App Intent plugin, deep link, Back Tap guide screen | Double back tap → app opens listening → expense saved |
| 6 | **Polish + ship** — categories CRUD, CSV export, empty states, dark mode, app icon, TestFlight | TestFlight build installed from the TestFlight app |
| 7 | *(later)* Android build, llama.rn fallback for non-Apple-Intelligence phones, widgets | — |

---

## 8. Risks

| Risk | Mitigation |
|---|---|
| Apple Intelligence off or model not downloaded | Confirm card with transcript; one-time hint to turn it on |
| Wrong auto-save (model too sure) | `unsure_fields` + `is_expense` gate; 4 s Undo; edit from History; eval script before each prompt change |
| Auto-listen picks up background talk | `is_expense` = false → nothing saved; 8 s idle stop; listening only on the Add tab while the app is in front |
| Indian accents / merchant names in speech-to-text | `en-IN` + `contextualStrings` with category names and known merchants |
| App Intent → React Native hand-off is fiddly in Expo | URL-scheme Shortcut fallback works with zero native code |
| Data loss (no server) | iCloud device backup + CSV export; later optional iCloud Drive file sync |

---

## 9. Decisions (2026-11-18)

| Question | Answer | Effect on plan |
|---|---|---|
| Test device | iPhone 15 Pro or newer, iOS 26+ | iOS deployment target 26.0. Apple Foundation Models is always expected. |
| Voice language | English (Indian) only | Locale `en-IN`. |
| Add screen | **B · Voice first** | Main tab = listening state + "Type instead" (keypad sheet from direction A) + "Just added" list. |
| Voice save | Auto-save when confident | Model returns no `unsure_fields` → save at once + 4 s Undo. Otherwise → confirm card. |
| Parsing | **AI only, accuracy over speed** (updated) | Rule parser removed. Foundation Models extracts every entry, with user history as context. |
| Start of listening | **Automatic, no tap** (updated) | Add tab listens on every open / foreground / shortcut launch. Stops on tab change, background, or 8 s silence. |

## 9a. Open questions (defaults used until answered)

1. Paid Apple Developer account? Needed for TestFlight. *Default: assume yes by Phase 6.*
2. Log expenses for past dates in v1? *Default: yes, as an optional date chip on the confirm card / keypad sheet.*
3. App name "Kharcha"? *Default: keep.*
4. Category icons: curated line icons + tint, or free emoji? *Default: line icons + tint.*

---

## 10. UI design

Design canvas (private link): https://claude.ai/artifact/6ATJsuVmwLZnQai2eFX3Hh

- **A · Keypad first** (interactive): keypad open on launch, smart category chips, mic + Save. Fastest for exact amounts.
- **B · Voice first** (chosen): listens as soon as the app opens; live transcript; keypad is secondary. After a save it shows Undo and keeps listening.
- **C · Smart line**: one chat-style input; typed or spoken text is parsed live into "₹100 · Travel · Metro card".
- Shared: voice confirm sheet, History (grouped by day), Insights (month total, category bars, 6-month trend).
- Visual language: warm off-white ground, one green accent, Inter for text, Space Grotesk for amounts, line icons, 44 px+ touch targets.
- **Motion** (`src/shared/motion/`, added 2026-11-28). Motion explains a change: if nothing changed, nothing moves.
  - Springs with no bounce: press 120 ms, quick 200 ms, standard 350 ms, data 500 ms. A spring comes to rest at about 1.5× its time.
  - The one bounce is the saved moment: a new expense drops into Just Added, and the today total rolls to the new value.
  - A value moves from its old number to its new one, never again from zero. A change made on another tab plays when the user comes back (`useSeenValue`).
  - When a screen opens, the native push or sheet is the only motion (`stillOnOpen` on each stack). The Insights switch is a crossfade.
  - Content moves 8 px at most, stagger 30 ms for up to 5 items, and exits are faster than entries. Reduce Motion turns movement off.
  - The mic ring follows the voice volume while listening.
  - Haptics: selection for choices, success only when money is recorded or paid, warning for problems, a light tap for other saves.

---

## 11. Build status (2026-11-18)

All six phases are built. "Verified" means tested on the iPhone 17 Pro simulator (iOS 26.4) or by unit tests; real-device items are listed separately.

| Phase | Result | How it was verified |
|---|---|---|
| 0 Setup | Done | Dev build runs; typecheck, lint, expo-doctor pass |
| 1 Data layer | Done | Unit tests on the real repository code (better-sqlite3, TZ=Asia/Kolkata): IST-midnight day/month split, paise, migrations, search, category rules |
| 2 Add tab | Done | Simulator: keypad sheet save, category chips, date choice, Undo toast removes the row |
| 3 History + Insights | Done | Simulator with 1,000 seeded rows: smooth scroll, paging, day totals; Insights totals equal a direct SQL check |
| 4 Voice + AI | Done | Unit tests for timing, decision and fallback rules, and for the real AI SDK path (`generateText` + `Output.object` + the exact schema) against a mock model; simulator: auto-save, confirm card and "not an expense" paths through the DEV sentence field; **prompt accuracy on Apple's on-device model (Mac): amount 57/57, category 56/57, expense-or-not 60/60, median 1.7 s**. If the model is unavailable, the Add tab says why and every expense goes to the confirm card |
| 5 Shortcut | Done | App Intent "Log Expense" + 3 Siri phrases present in the built app's App Intents metadata; `kharcha://record?src=shortcut` opens the Add tab and the saved row has source "shortcut" |
| 6 Polish | Done | Settings, category add/edit/remove, CSV export (1,012 rows, share sheet), dark mode, app icon |

**Not verifiable here (needs your iPhone):** real speech recognition and auto-listen with the microphone; the real Foundation Models call from the app (the simulator cannot run it); Back Tap / Action Button / Siri triggering the intent; signing and TestFlight (needs your Apple Developer account).

### Changes from the original plan

| Plan said | Built | Why |
|---|---|---|
| Drizzle ORM + `useLiveQuery` | Plain SQL repositories over a small adapter; a data-version counter refreshes screens | Fewer dependencies; the same code runs in unit tests on better-sqlite3 |
| lucide icons | SF Symbols (`expo-symbols`) for UI and categories | Native, no extra dependency, matches iOS |
| Undo toast at the bottom | Toast at the top | The iOS 26 tab bar area does not pass touches to views above it, so a bottom Undo button could not be tapped |
| Swipe to delete in History | Tap a row → edit sheet with Delete | Simpler; one edit path |
| Schema field order free | `note, amount, amountUnsure, category, categoryUnsure, isExpense` | With `isExpense` first, the model rejected short sentences like "blinkit 650" (amount accuracy 74 % → 100 %) |
| Date picker | Date chip with the last 7 days | No extra native dependency; older dates can be added later |

### Development-only helpers (never active on a real iPhone or in a release build)

- `src/features/voice/simulator-voice.ts` — voice input off in the simulator (CoreAudio deadlock without Mac microphone access).
- `src/features/extract/simulator-stand-in.ts` — answers the eval sentences when Apple's model cannot run in the simulator.
- `src/features/add/dev-sentence-input.component.tsx` — DEV field that sends a typed sentence through the voice path (`__DEV__` only).

## Sources

- [Callstack — on-device Apple LLM in React Native](https://callstack.com/blog/on-device-apple-llm-support-comes-to-react-native)
- [callstackincubator/ai (`@react-native-ai/apple`)](https://github.com/callstackincubator/ai)
- [jamsch/expo-speech-recognition](https://github.com/jamsch/expo-speech-recognition)
- [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58.md)
- [Apple WWDC25 — SpeechAnalyzer](https://developer.apple.com/videos/play/wwdc2025/277/)
