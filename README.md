# Investr-tfxCrypto — Full Mock (Front-End Only)

A digital asset banking platform prototype with **two SPAs sharing one codebase**:

- **User app** — `index.html`
- **Admin app** — `admin.html`

**Current phase: MOCK ONLY.** `localStorage` acts as the database. No network calls.
Works by double-clicking `index.html` — no server required.

---

## Quick Start

1. Open `index.html` in Chrome, Firefox, Safari, or Edge 90+.
2. Log in with `demo@investr-tfxcrypto.com` / `Password123`.
3. Open `admin.html` for the admin panel.

**No build step. No `npm install`. No server. No `type="module"`.**

If `localStorage` is unavailable (some private-browsing setups), the app falls
back to an in-memory store — everything works, but data won't survive reload.

---

## Demo Credentials

### User app
| Field | Value |
|---|---|
| Email | `demo@investr-tfxcrypto.com` |
| Password | `Password123` |

### Admin app
| Role | Email | Password | 2FA |
|---|---|---|---|
| Super Admin | `admin@investr-tfxcrypto.com` | `Admin123!` | any 6 digits |
| Finance | `finance@investr-tfxcrypto.com` | `Finance123!` | any 6 digits |
| Support Agent | `support@investr-tfxcrypto.com` | `Support123!` | not required |

Full seed data in `docs/DEMO-CREDENTIALS.md`.

---

## File Structure



**To migrate to Supabase, you replace 3 files:**
1. `db.js` → `supabase.from('users').select(...)` etc.
2. `auth-service.js` → `supabase.auth.signInWithPassword(...)`
3. `realtime-service.js` → `supabase.channel(...)`

**Everything else stays untouched.** This is the entire point of the layering:
`db.js` defines a strict contract, views only call `DB.*`, and `docs/MIGRATION.md`
shows the exact SQL + RLS + Edge Function to implement the same contract on
Supabase.

---

## What's Implemented

### User App
- Auth (login / register / forgot password / `?ref=CODE` capture)
- Dashboard, Markets, Trade, Wallet, Deposit, Withdraw, Buy, Invest, Referral,
  Earn, Square, Profile, AI Support, Notifications
- Live price simulation every 2.5s
- Payout engine every 5s (auto-credits scheduled investment days)
- 10% referral commission auto-paid on first investment

### Admin App
- Role-based auth (Super Admin / Finance / Support)
- Dashboard, Users, Withdrawals, KYC, Approvals, Transactions, Investments,
  Referrals, Broadcasts, Tickets, Coins, Settings, Audit, Health, Team
- **Two-person rule** (≥ $10,000 or deletion/ban/settings, blocks self-approval)
- **Global search (Ctrl+K)** across users, transactions, investments
- CSV exports on every list view

Full feature checklist in `docs/SCHEMA.md` (per-entity) and the master prompt.

---

## Known Mock-Only Limitations

- **Passwords stored plaintext** in `localStorage`. Supabase Auth hashes
  automatically. NEVER ship this mock to production.
- **localStorage is XSS-vulnerable.** A production deployment needs a strict
  Content-Security-Policy and HttpOnly cookies (Supabase sets these).
- **No CSRF protection.** Supabase JWT handles this.
- **No rate limiting.** Supabase handles.
- **Price simulation is a random walk.** Real prices come from a market data
  feed (CoinGecko / Binance / etc.).
- **No file uploads.** KYC images in the mock are just UI placeholders. Supabase
  Storage handles real uploads.

---

## Browser Support

- Chrome / Edge 90+
- Firefox 88+
- Safari 14+

Requires `localStorage` (graceful fallback to memory), `navigator.clipboard`
(graceful fallback to `document.execCommand`), `Chart.js 4.4` (CDN in shells).

---

## License

Prototype / demonstration only. Not for real funds. See `docs/SECURITY.md`.