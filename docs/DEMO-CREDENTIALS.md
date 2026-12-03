# Demo Credentials & Seed Data

## User App

| Field | Value |
|---|---|
| Email | `demo@investr-tfxcrypto.com` |
| Phone | `+1 (555) 123-4567` (login also accepts this) |
| Password | `Password123` |
| Federal Code | `ITFX-8839-XA` |
| Referral Code | `ITFX-ADAM-XXXX` (XXXX is a random 4-digit suffix generated at seed time) |

## Admin App

| Role | Email | Password | 2FA |
|---|---|---|---|
| Super Admin | `admin@investr-tfxcrypto.com` | `Admin123!` | any 6 digits |
| Finance | `finance@investr-tfxcrypto.com` | `Finance123!` | any 6 digits |
| Support Agent | `support@investr-tfxcrypto.com` | `Support123!` | not required |

"Any 6 digits" means the mock accepts any input matching `/^\d{6}$/`.
In Supabase, this becomes `supabase.auth.mfa.challenge()`.

---

## Seeded User Data — "Adam Harris"

### Wallets
| Wallet | Holdings |
|---|---|
| **spot** | 0.85 BTC, 12.5 ETH, 25,400 USDT, 120 SOL, 8 BNB, 5,000 XRP, 10,000 ADA, 50,000 DOGE, 5M SHIB, 10M PEPE |
| **funding** | 1,200 USDT, 0.05 BTC |
| **futures** | 8,500 USDT |
| **earn** | 15,000 USDT, 5 ETH, 40 SOL |
| **margin** | 3,200 USDT |

Approximate USD total: **~$114,000** (at seed prices).

### Transactions (4)
- `t1` — deposit 0.5 BTC = +$17,700 — Completed
- `t2` — order BTC/USDT −0.1 = −$3,540 — Filled
- `t3` — deposit 5,000 USDT — Completed
- `t4` — withdrawal −2 ETH = −$3,956 — Completed

### Investments (holdings list, 3)
- 0.15 BTC @ $28,000 (2025-06-10)
- 3 ETH @ $1,500 (2025-08-22)
- 50 SOL @ $20 (2025-09-15)

### Payment Methods
- Bank: **Chase Bank** ••••4321
- Card: **Visa** ••••8765 (expires 12/28)

### Referrals (1)
- **Alex Morgan** — `alex@email.com` — joined 2026-07-10
  - First investment: $3,000
  - Commission earned: $300 (10%)
  - Status: Completed

### Devices (2)
- iPhone 15 Pro (192.168.1.42, New York US)
- MacBook Pro (192.168.1.43, New York US)

### Login History (1)
- 2026-11-07 08:41, Chrome/Windows, New York US, Success

### Notifications (3)
- Deposit Confirmed (unread)
- New Login Detected (unread)
- Order Filled (read)

---

## Seeded Admin Data

### Platform Settings