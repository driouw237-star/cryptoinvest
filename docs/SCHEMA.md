# Database Schema

This document mirrors `src/shared/js/db.js` method-by-method into the
PostgreSQL / Supabase tables you'll create during migration.

**Mock ↔ Prod mapping:**
- In the mock, "tables" are localStorage keys (`itfx_users`, etc.).
- In Supabase, each of these becomes a real Postgres table.
- Column names are camelCase in JS, snake_case in Postgres (mapping
  documented per table below).
- `jsonb` columns collapse into separate tables during migration — see
  `docs/MIGRATION.md` for the full normalize step.

---

## Table: `users`

Storage key (mock): `itfx_users` (array)
Supabase table: `users`

| Column (JS) | Column (PG) | Type | Notes |
|---|---|---|---|
| `id` | `id` | `text` PK | `usr_<timestamp>_<rand>` |
| `name` | `name` | `text` | required |
| `email` | `email` | `text` unique | lowercased |
| `phone` | `phone` | `text` | optional |
| `password` | `password_hash` | `text` | **MOCK stores plaintext — Supabase Auth hashes** |
| `federalCode` | `federal_code` | `text` | e.g. `ITFX-8839-XA` |
| `joinDate` | `join_date` | `date` | ISO `YYYY-MM-DD` |
| `kycStatus` | `kyc_status` | `text` | `Unverified` / `Pending` / `Verified` / `Rejected` |
| `status` | `status` | `text` | `Active` / `Suspended` / `Frozen` / `Banned` |
| `twoFactorEnabled` | `two_factor_enabled` | `bool` | |
| `antiPhishingCode` | `anti_phishing_code` | `text` | |
| `country` | `country` | `text` | |
| `balanceVisible` | `balance_visible` | `bool` | default true |
| `referralCode` | `referral_code` | `text` unique | `ITFX-<NAME>-<4 digits>` |
| `referralCommission` | `referral_commission` | `numeric` | total earned |
| `referredBy` | `referred_by` | `text` FK → users.id | nullable |
| `firstInvestmentMade` | `first_investment_made` | `bool` | prevents double commission |
| `totalEarned` | `total_earned` | `numeric` | |
| `forcePasswordChange` | `force_password_change` | `bool` | set by admin reset |
| `wallets` | `wallets` | `jsonb` | `{ spot:{...}, funding:{...}, ... }` |
| `investments` | `investments` | `jsonb` | `[{ coin, amount, buyPrice, date }]` |
| `transactions` | `transactions` | `jsonb` | `[{ id, type, asset, amount, value, status, date, note }]` |
| `devices` | `devices` | `jsonb` | `[{ id, name, ip, location, last }]` |
| `loginHistory` | `login_history` | `jsonb` | `[{ date, ip, loc, device, status }]` |
| `bankAccounts` | `bank_accounts` | `jsonb` | `[{ id, bank, last4, holder }]` |
| `creditCards` | `credit_cards` | `jsonb` | `[{ id, brand, last4, exp }]` |
| `withdrawalWhitelist` | `withdrawal_whitelist` | `jsonb` | `[{ id, label, address }]` |
| `notifications` | `notifications` | `jsonb` | `[{ id, type, title, desc, time, read }]` |
| `adminNotes` | `admin_notes` | `jsonb` | `[{ admin, text, date }]` |
| `referrals` | `referrals` | `jsonb` | `[{ userId, name, email, joined, firstInvestment, commissionEarned, status, completedAt }]` |

**Migration note:** In production, `wallets`, `transactions`, `investments`,
`notifications`, `devices`, `loginHistory`, `bankAccounts`, `creditCards`,
`withdrawalWhitelist`, `adminNotes`, and `referrals` become **separate
tables with a `user_id` FK**. See MIGRATION.md for the exact split.

---

## Table: `admin_accounts`

Storage key (mock): `itfx_admin_accounts` (array)
Supabase table: `admin_accounts`

| Column | PG Column | Type | Notes |
|---|---|---|---|
| `id` | `id` | `text` PK | `adm_<name>` |
| `name` | `name` | `text` | |
| `email` | `email` | `text` unique | lowercased |
| `password` | `password_hash` | `text` | **MOCK plaintext — Supabase Auth hashes** |
| `role` | `role` | `text` | `Super Admin` / `Finance` / `Support Agent` |
| `twoFactor` | `two_factor` | `bool` | required for Super Admin + Finance |
| `active` | `active` | `bool` | |
| `createdAt` | `created_at` | `date` | |

---

## Table: `transactions`

Supabase table: `transactions`
*In the mock, transactions live inside `users.transactions[]`. In Supabase
they get their own table with a `user_id` FK.*

| Column | PG Column | Type | Notes |
|---|---|---|---|
| `id` | `id` | `text` PK | `tx_<ts>_<rand>` |
| `userId` | `user_id` | `text` FK → users.id | |
| `type` | `type` | `text` | `deposit` / `withdrawal` / `order` / `payout` / `referral` / `invest` / `admin_adjustment` / `refund` / `transfer` |
| `asset` | `asset` | `text` | `BTC` / `USDT` / `BTC/USDT` / ... |
| `amount` | `amount` | `numeric` | signed (negative = outflow) |
| `value` | `value` | `numeric` | signed USD equivalent |
| `status` | `status` | `text` | `Completed` / `Pending` / `Failed` / `Filled` / `Refunded` |
| `date` | `date` | `timestamptz` | |
| `note` | `note` | `text` | nullable |

**Indexes:** `user_id`, `type`, `date DESC`.

---

## Table: `investment_schedules`

Storage key (mock): `itfx_invest_schedules` (array)
Supabase table: `investment_schedules`

| Column | PG Column | Type | Notes |
|---|---|---|---|
| `id` | `id` | `text` PK | `inv_<ts>_<rand>` |
| `userId` | `user_id` | `text` FK → users.id | |
| `planId` | `plan_id` | `text` | `starter` / `growth` / `premium` |
| `planName` | `plan_name` | `text` | |
| `principal` | `principal` | `numeric` | USD invested |
| `roi` | `roi` | `numeric` | percent (e.g. `20` for 20%) |
| `totalReturn` | `total_return` | `numeric` | principal × (1 + roi/100) |
| `dailyAmount` | `daily_amount` | `numeric` | totalReturn / days |
| `startDate` | `start_date` | `text` | ISO string |
| `startTimestamp` | `start_timestamp` | `bigint` | ms epoch |
| `status` | `status` | `text` | `active` / `completed` |
| `days` | `days` | `jsonb` | `[{ dayNumber, amount, payoutTimestamp, dateLabel, paid, paidAt }]` |
| `completedAt` | `completed_at` | `text` | nullable |
| `deletedUserId` | `deleted_user_id` | `text` | set when user is deleted |

**Migration note:** `days[]` becomes a child table `investment_payouts`
(`schedule_id`, `day_number`, `amount`, `payout_timestamp`, `paid`, `paid_at`).
This makes the payout cron query trivial:
```sql
SELECT * FROM investment_payouts
WHERE paid = false AND payout_timestamp <= now();
```

**Indexes:** `user_id`, `status`, `(status, start_timestamp)`.

---

## Table: `withdrawal_queue`

Storage key (mock): `itfx_withdrawal_queue`
Supabase table: `withdrawal_queue`

| Column | PG Column | Type |
|---|---|---|
| `id` | `id` | `text` PK (`wd_<ts>_<rand>`) |
| `userId` | `user_id` | `text` FK → users.id |
| `userName` | `user_name` | `text` (denormalized) |
| `userEmail` | `user_email` | `text` (denormalized) |
| `amount` | `amount` | `numeric` |
| `asset` | `asset` | `text` |
| `method` | `method` | `text` |
| `date` | `date` | `timestamptz` |
| `status` | `status` | `text` (`Pending` / `Approved` / `Rejected`) |
| `processedAt` | `processed_at` | `timestamptz` |
| `processedBy` | `processed_by` | `text` FK → admin_accounts.id |

---

## Table: `kyc_queue`

Storage key (mock): `itfx_kyc_queue`
Supabase table: `kyc_queue`

| Column | PG Column | Type |
|---|---|---|
| `id` | `id` | `text` PK (`kyc_<ts>_<rand>`) |
| `userId` | `user_id` | `text` FK → users.id |
| `userName` | `user_name` | `text` |
| `userEmail` | `user_email` | `text` |
| `submittedAt` | `submitted_at` | `timestamptz` |
| `status` | `status` | `text` (`Pending` / `Approved` / `Rejected`) |
| `processedAt` | `processed_at` | `timestamptz` |
| `processedBy` | `processed_by` | `text` FK → admin_accounts.id |
| `note` | `note` | `text` |

---

## Table: `pending_approvals`

Storage key (mock): `itfx_pending_approvals`
Supabase table: `pending_approvals`

Two-person rule queue.

| Column | PG Column | Type | Notes |
|---|---|---|---|
| `id` | `id` | `text` PK (`appr_<ts>_<rand>`) |
| `actionType` | `action_type` | `text` | `balance_adjustment` / `delete_user` / `change_status` / `approve_withdrawal` / `settings_change` |
| `target` | `target` | `text` | human-readable |
| `payload` | `payload` | `jsonb` | action-specific |
| `description` | `description` | `text` | |
| `requestedBy` | `requested_by` | `text` | admin name |
| `requestedById` | `requested_by_id` | `text` FK → admin_accounts.id | |
| `requestedAt` | `requested_at` | `timestamptz` | |
| `status` | `status` | `text` | `Pending` / `Approved` / `Rejected` |
| `processedBy` | `processed_by` | `text` FK | |
| `processedAt` | `processed_at` | `timestamptz` | |

**Invariant:** `processed_by <> requested_by_id` when `status = 'Approved'`.
Enforce via Postgres trigger or RLS policy.

---

## Table: `referral_ledger`

Storage key (mock): `itfx_referral_ledger`
Supabase table: `referral_ledger`

| Column | PG Column | Type |
|---|---|---|
| `id` | `id` | `text` PK (`led_<ts>_<rand>`) |
| `referrerId` | `referrer_id` | `text` FK → users.id |
| `referralName` | `referral_name` | `text` |
| `referralUserId` | `referral_user_id` | `text` FK → users.id |
| `firstInvestment` | `first_investment` | `numeric` |
| `commission` | `commission` | `numeric` |
| `planName` | `plan_name` | `text` |
| `date` | `date` | `timestamptz` |

**Indexes:** `referrer_id`, `date DESC`.

---

## Table: `broadcasts`

Storage key (mock): `itfx_broadcasts`
Supabase table: `broadcasts`

| Column | PG Column | Type |
|---|---|---|
| `id` | `id` | `text` PK (`bcast_<ts>_<rand>`) |
| `title` | `title` | `text` |
| `body` | `body` | `text` |
| `type` | `type` | `text` (`info` / `success` / `warning` / `error`) |
| `target` | `target` | `text` (`all` / `kyc_pending` / `high_balance` / `new_users`) |
| `recipientCount` | `recipient_count` | `int` |
| `sentBy` | `sent_by` | `text` FK → admin_accounts.id |
| `date` | `date` | `timestamptz` |

---

## Table: `support_chats`

Storage key (mock): `itfx_support_chats`
Supabase table: `support_chats`

| Column | PG Column | Type |
|---|---|---|
| `id` | `id` | `text` PK (`chat_<ts>_<rand>`) |
| `userId` | `user_id` | `text` FK → users.id |
| `userName` | `user_name` | `text` |
| `userEmail` | `user_email` | `text` |
| `topic` | `topic` | `text` |
| `status` | `status` | `text` (`open` / `resolved`) |
| `lastAt` | `last_at` | `timestamptz` |
| `messages` | `messages` | `jsonb` | `[{ role, text, time }]` |

**Migration note:** `messages[]` becomes `support_messages`
(`chat_id`, `role`, `text`, `created_at`). Enables Realtime subscriptions
on individual messages.

---

## Table: `audit_log`

Storage key (mock): `itfx_admin_audit`
Supabase table: `audit_log`

| Column | PG Column | Type |
|---|---|---|
| `id` | `id` | `text` PK (`audit_<ts>_<rand>`) |
| `timestamp` | `timestamp` | `timestamptz` |
| `adminId` | `admin_id` | `text` FK → admin_accounts.id |
| `adminName` | `admin_name` | `text` (denormalized) |
| `action` | `action` | `text` |
| `target` | `target` | `text` |
| `before` | `before` | `text` (or `jsonb`) |
| `after` | `after` | `text` (or `jsonb`) |
| `reason` | `reason` | `text` |
| `ip` | `ip` | `inet` |

**Indexes:** `timestamp DESC`, `admin_id`, `action`.

---

## Table: `platform_settings`

Storage key (mock): `itfx_platform_settings` (single object)
Supabase table: `platform_settings` (single row, `id = 1`)

| Column | PG Column | Type |
|---|---|---|
| `platformName` | `platform_name` | `text` |
| `supportEmail` | `support_email` | `text` |
| `supportPhone` | `support_phone` | `text` |
| `maintenanceMode` | `maintenance_mode` | `bool` |
| `registrationEnabled` | `registration_enabled` | `bool` |
| `depositsEnabled` | `deposits_enabled` | `bool` |
| `withdrawalsEnabled` | `withdrawals_enabled` | `bool` |
| `investmentsEnabled` | `investments_enabled` | `bool` |
| `referralEnabled` | `referral_enabled` | `bool` |
| `referralRate` | `referral_rate` | `numeric` (0.10 = 10%) |
| `referralMinInvestment` | `referral_min_investment` | `numeric` |
| `minWithdrawal` | `min_withdrawal` | `numeric` |
| `maxDailyWithdrawal` | `max_daily_withdrawal` | `numeric` |
| `autoApproveWithdrawalThreshold` | `auto_approve_withdrawal_threshold` | `numeric` |
| `twoPersonThreshold` | `two_person_threshold` | `numeric` |
| `tradingFeeMaker` | `trading_fee_maker` | `numeric` |
| `tradingFeeTaker` | `trading_fee_taker` | `numeric` |
| `buyCryptoFee` | `buy_crypto_fee` | `numeric` |
| `investmentPlans` | `investment_plans` | `jsonb` |

---

## Table: `user_tags`

Storage key (mock): `itfx_user_tags` (object `{ userId: [tags] }`)
Supabase table: `user_tags`

| Column | PG Column | Type |
|---|---|---|
| `userId` | `user_id` | `text` PK FK → users.id |
| `tags` | `tags` | `jsonb` (`text[]`) |

---

## Table: `filter_presets`

Storage key (mock): `itfx_filter_presets`
Supabase table: `filter_presets`

| Column | PG Column | Type |
|---|---|---|
| `id` | `id` | `text` PK (`preset_<ts>`) |
| `name` | `name` | `text` |
| `filters` | `filters` | `jsonb` |
| `createdBy` | `created_by` | `text` FK → admin_accounts.id (nullable) |

---

## Table: `coin_config`

Storage key (mock): `itfx_coin_config` (object `{ ticker: { price, volatility, buyable } }`)
Supabase table: `coin_config`

| Column | PG Column | Type |
|---|---|---|
| `ticker` | `ticker` | `text` PK |
| `price` | `price` | `numeric` |
| `volatility` | `volatility` | `numeric` |
| `buyable` | `buyable` | `bool` |

---

## Mock → DB.method map

Quick reference: which `DB.*` method reads/writes which key.

| Method | Reads | Writes |
|---|---|---|
| `DB.users.list()` | users | — |
| `DB.users.getById(id)` | users | — |
| `DB.users.getByEmail(email)` | users | — |
| `DB.users.create(u)` | users | users |
| `DB.users.update(id, patch)` | users | users |
| `DB.users.delete(id)` | users, schedules | users, schedules |
| `DB.users.search(q)` | users | — |
| `DB.users.filter(opts)` | users | — |
| `DB.users.addTag/removeTag/getTags` | tags | tags |
| `DB.transactions.listByUser(id)` | users | — |
| `DB.transactions.listAll()` | users | — |
| `DB.transactions.create(id, tx)` | users | users |
| `DB.transactions.update/delete` | users | users |
| `DB.transactions.filter(opts)` | users | — |
| `DB.wallets.get/set` | users | users (set) |
| `DB.wallets.credit` | users | users |
| `DB.wallets.debit` | users | users |
| `DB.wallets.transfer` | users | users |
| `DB.investments.listByUser(id)` | schedules | — |
| `DB.investments.listAll()` | schedules | — |
| `DB.investments.create` | schedules | schedules |
| `DB.investments.update` | schedules | schedules |
| `DB.investments.processDue(id)` | schedules, users | schedules, users |
| `DB.investments.processAllDue()` | (delegates) | |
| `DB.referrals.getCode` | users | — |
| `DB.referrals.getByCode` | users | — |
| `DB.referrals.listReferrals` | users | — |
| `DB.referrals.registerReferral` | users | users |
| `DB.referrals.payFirstInvestmentCommission` | users, referral_ledger | users, referral_ledger |
| `DB.referrals.ledger(id)` | referral_ledger | — |
| `DB.auth.login(email, pw)` | users | session |
| `DB.auth.register(input)` | users, pending_referral | users, session |
| `DB.auth.logout()` | — | session |
| `DB.auth.getCurrentUser()` | session, users | — |
| `DB.admin.login` | admin_accounts, audit | admin_session, audit |
| `DB.admin.logout` | — | admin_session |
| `DB.admin.getCurrentAdmin()` | admin_session, admin_accounts | — |
| `DB.admin.listAll` | admin_accounts | — |
| `DB.admin.update` | admin_accounts | admin_accounts |
| `DB.admin.withdrawalQueue.*` | withdrawal_queue | withdrawal_queue, users (approve) |
| `DB.admin.kycQueue.*` | kyc_queue | kyc_queue, users (approve/reject) |
| `DB.admin.approvals.*` | approvals | approvals, various |
| `DB.settings.get/update` | platform_settings | platform_settings |
| `DB.notifications.*` | users | users |
| `DB.notifications.broadcast` | users, broadcasts | users, broadcasts |
| `DB.chats.*` | support_chats | support_chats |
| `DB.audit.log` | audit_log | audit_log |
| `DB.audit.list` | audit_log | — |
| `DB.audit.filter` | audit_log | — |

---

## Entity relationships (ERD sketch)

```
users ─┬─< transactions            (via users.transactions[] → transactions.user_id)
       ├─< investment_schedules    (users.id = schedules.user_id)
       ├─< support_chats           (users.id = chats.user_id)
       ├─< withdrawal_queue        (users.id = wd.user_id)
       ├─< kyc_queue               (users.id = kyc.user_id)
       ├─< referral_ledger         (referrer_id, referral_user_id)
       └─1 referred_by             (self-join)

admin_accounts ─┬─< audit_log
                ├─< pending_approvals (requested_by_id, processed_by)
                ├─< withdrawal_queue  (processed_by)
                ├─< kyc_queue         (processed_by)
                └─< broadcasts        (sent_by)

transactions       — flat ledger, denormalized for speed
investment_schedules ─< investment_payouts   (via jsonb `days` → child table)
support_chats       ─< support_messages      (via jsonb `messages` → child table)
platform_settings   — single row
```

---

**Batch 2 complete.** Next up: **Batch 3 — user app views** (17 modules, ~4,200 lines).