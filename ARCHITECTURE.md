# Kolo — Architecture

> **Thesis:** Ajo where nobody can run away with the money.

## 1. Pitch

Kolo is a savings circle (ajo / esusu / susu / chama / paluwagan / hụi / arisan / tanda / committee) that runs on Pi. A group agrees on an amount and a schedule, and everyone puts in each round. One member takes the whole pot each round until everyone has had a turn.

**What's different.** Kolo removes the two ways a circle traditionally fails:

1. **The collector disappears with the pot.** In Kolo no person holds the money. Every contribution and every payout is a Pi transaction with a public on-chain hash.
2. **A member collects early, then stops paying.** Every Kolo member is a KYC-verified Pi user: one human, one account. Each member carries a **reliability record** across all their circles, and the payout order uses it, so a stranger has to earn an early slot.

**Why now / why Pi:**
- No savings-circle app exists on Pi. We found zero GitHub repos, and the closest product, ThriftHub, runs on naira and Paystack.
- Pi's biggest communities all have a savings-circle tradition: Nigeria, the Philippines, Vietnam, Indonesia, India and Pakistan.
- Pi's core team has said escrow and subscription-style contracts are its priority use cases.

## 2. Problem (playbook gate)

| | |
|---|---|
| **Who** | A market trader in Lagos in a 10-person weekly ajo run by an *alajo* (collector). Or an office group in Manila running a paluwagan. |
| **Today's workaround** | Cash or bank transfers to the collector, tracked in a notebook or WhatsApp group. The collector takes a fee, often one contribution per cycle. Trust is personal, so groups stay small and local. |
| **Cost** | (a) Collector fraud: the whole pot is lost. Example to source: a Nigerian news report of an alajo absconding. (b) The collector's fee: about 1/30 of monthly savings for daily collectors. (c) Defaults after early payout. Figures are **hypotheses until sourced** in `docs/build-log.md`. |
| **Outside evidence** | Naira ajo apps exist (Ajo, ThriftHub, Launchpad.ng coverage), which shows demand. TODO: cite one news report of collector fraud. |
| **Sponsor removal test** | Remove Pi and three things vanish: identity (KYC'd one-human-one-account), the payment rail, and the public transaction proof. The core flow stops working. |

## 3. Capability map

Each flow is listed with the Pi rail behind it. Everything runs on real Testnet or Mainnet; nothing is mocked.

| Flow | Pi capability | Exact call |
|---|---|---|
| Sign in | Pi Authentication | Client: `Pi.authenticate(['username','payments','wallet_address'], onIncompletePaymentFound)`. Server verifies: `GET https://api.minepi.com/v2/me` with `Authorization: Bearer <accessToken>` |
| Contribute to a round | U2A payment | Client: `Pi.createPayment({amount, memo, metadata})`. Server: `POST /v2/payments/{id}/approve`, then `POST /v2/payments/{id}/complete {txid}` with `Authorization: Key <API key>` |
| Verify a contribution | Platform API + chain | `GET /v2/payments/{id}`: `status.transaction_verified`, `transaction.txid`. Linked to Pi Block Explorer |
| Recover a stuck payment | SDK callback | `onIncompletePaymentFound(payment)`. Server completes it if it has a txid, otherwise cancels it |
| Pay the round's recipient | A2U payment | `POST /v2/payments` (`{payment:{amount,memo,metadata,uid}}`), sign and submit a Stellar-format tx from the app wallet to the Pi Horizon server, then `POST /v2/payments/{id}/complete` |
| Invite members | Native share | `Pi.openShareDialog(title, message)` with the PiNet invite URL |
| Rich invite links | PiNet | `<sub>.pinet.com` subdomain with OG metadata |
| Listing | Developer Portal | Domain validation key at `/validation-key.txt`, privacy policy, Mainnet listing |

## 4. The payout question (biggest risk)

The Pi SDK docs say **A2U is Testnet-only**. Other sources say "selected Mainnet apps", and one developer reports that a Mainnet app wallet is granted after the Testnet app makes A2U payouts to 5 unique wallets. **Pi Next only accepts Mainnet apps.** So the payout design is layered:

| Mode | How a payout happens | Custody | When we use it |
|---|---|---|---|
| **A. Escrow (default)** | Contributions are U2A into the Kolo app wallet. When a round is fully funded, a single A2U payout goes to that round's recipient. | Kolo's app wallet holds a round's pot only until it's funded, then it's paid out immediately. Every move is on-chain. | Testnet now. Mainnet once A2U is enabled for our app. |
| **B. Direct (fallback)** | Each member pays the round recipient's wallet directly. Kolo verifies the transfer on Pi Horizon (from, to, amount, memo). | None: Kolo never touches funds. | Mainnet if A2U is not granted in time. |
| **C. Contract (stretch)** | A Soroban escrow contract per circle (Pi Protocol 23). | The contract. | Only if third-party contract deploys on Mainnet are confirmed and time allows. |

**M1 spike:** find out in the Developer Portal whether our Mainnet app wallet can make A2U payouts, and what unlocks it. Record the answer in `docs/build-log.md` and lock the mode.

## 5. System overview

```mermaid
flowchart LR
  subgraph PiBrowser[Pi Browser / Sandbox]
    UI[Kolo web app<br/>Next.js client]
    SDK[pi-sdk.js]
  end
  subgraph Vercel
    RH[Route handlers<br/>/api/*]
    SSR[Server components]
    LIB[lib/pi: platform client<br/>lib/ledger: round state machine]
  end
  DB[(Turso / libSQL<br/>Drizzle ORM)]
  PiAPI[Pi Platform API<br/>api.minepi.com]
  Horizon[Pi Horizon<br/>Testnet / Mainnet]
  Wallet[Kolo app wallet]

  UI --> SDK
  SDK -- auth + payment dialogs --> PiAPI
  UI --> RH
  RH --> LIB
  SSR --> LIB
  LIB --> DB
  LIB -- approve / complete / A2U --> PiAPI
  LIB -- submit payout tx --> Horizon
  Wallet -. signs payouts .-> LIB
```

## 6. Components

- **Web app** (`src/app`): Next.js 16 App Router with Cache Components on. Pages that read the session render behind `<Suspense>`. The Pi SDK is loaded with `next/script`.
- **Pi client** (`src/lib/pi/`):
  - `client.ts` (browser): typed wrapper around `window.Pi` covering init, authenticate, createPayment and share.
  - `platform.ts` (server): `fetch` wrapper for `api.minepi.com`.
  - `a2u.ts` (server, M3): A2U creation, signing and submission.
- **Auth** (`src/lib/auth/`): Pi access token → `/v2/me` → upsert user → iron-session cookie. **Never trust a uid sent from the client.**
- **Ledger** (`src/lib/ledger/`): pure functions for amounts (integer micro-units), rotation schedule, round state machine and reliability scoring. Unit-tested with no I/O.
- **DB** (`src/db/`): Drizzle schema on libSQL. Local file in dev, Turso in production.

## 7. Data model

Amounts are stored as integers in **micro-Pi** (1 Pi = 10,000,000 units, Stellar's 7 decimal places). Floats are never used for money.

```
users        id, pi_uid (unique), username, wallet_address?, created_at
circles      id, name, invite_code (unique), creator_id → users,
             amount_units, cadence (daily|weekly|monthly), size,
             status (forming|active|completed|cancelled), payout_mode (escrow|direct),
             starts_at, network (testnet|mainnet), created_at
memberships  id, circle_id, user_id, slot (payout position, 1..size),
             status (active|late|defaulted|left), joined_at
rounds       id, circle_id, number, recipient_membership_id, due_at,
             status (open|funded|paying|paid|overdue), payout_payment_id?
payments     id = Pi payment identifier, kind (contribution|payout|test),
             direction (u2a|a2u), user_id, circle_id?, round_id?, amount_units,
             status (created|approved|completed|cancelled|failed), txid?,
             raw_json, created_at, updated_at
```

Reliability is **derived, not stored**: on-time contributions, late ones, defaults and completed circles, computed from `payments` and `rounds`.

## 8. Key flows

### 8.1 Contribute (the flow the demo hinges on)

```mermaid
sequenceDiagram
  participant M as Member (Pi Browser)
  participant K as Kolo server
  participant P as Pi Platform API
  participant C as Pi chain
  M->>K: POST /api/rounds/:id/contribute (intent)
  K-->>M: amount, memo, metadata{roundId, membershipId}
  M->>P: Pi.createPayment(...)
  P-->>M: onReadyForServerApproval(paymentId)
  M->>K: POST /api/payments/approve {paymentId}
  K->>P: GET /v2/payments/:id (check amount/metadata/user match intent)
  K->>P: POST /v2/payments/:id/approve
  M->>C: user signs in Pi Wallet
  P-->>M: onReadyForServerCompletion(paymentId, txid)
  M->>K: POST /api/payments/complete {paymentId, txid}
  K->>P: POST /v2/payments/:id/complete {txid}
  K->>P: GET /v2/payments/:id → transaction_verified
  K->>K: mark contribution; if round fully funded → status funded
  K-->>M: steps: approved → signed → verified (txid)
```

The UI shows named steps (**Approve → Sign → Confirm → Verified**), never a single spinner, and says "done" only after `transaction_verified` comes back from Pi.

### 8.2 Payout (escrow mode)

`funded`, then `paying`, then `paid`. The guard is a conditional update, `UPDATE rounds SET status='paying' WHERE id=? AND status='funded'`, so a round can never be paid twice. Pi allows one open A2U payment at a time, so payouts are serialized. A reconcile step resumes any round left in `paying`.

### 8.3 Join and payout order

The invite link leads to the circle preview. You sign in, then join. Slots are assigned by the creator's chosen rule: **reliability order** (default), creator-set order, or random draw. Members with no Kolo history can't take the first ⌈size/3⌉ slots.

## 9. Stack and why

| Choice | Why |
|---|---|
| Next.js 16 (App Router) + TypeScript | Playbook default; one deploy for the UI and API on Vercel's free tier |
| Tailwind v4 | Comes with the scaffold; design tokens live in `globals.css` |
| Drizzle + libSQL (Turso) | Zero-setup local SQLite file, free hosted tier, typed schema |
| iron-session | Encrypted cookie session; the Next 16 docs use it for Cache Components |
| `@stellar/stellar-sdk` (M3) | Pi's chain is Stellar-derived; A2U requires signing a tx from the app wallet |
| Vitest | Fast unit tests for the ledger logic |

## 10. Out of scope

- Fiat in any form: no naira, pesos, prices or off-ramp. This is a listing rule.
- Interest, lending, credit scores sold to third parties.
- In-app chat (WhatsApp exists; we share invite links into it).
- Any login other than Pi.
- Smart-contract escrow, unless the M1 spike makes it the only Mainnet path.

## 11. Milestones

Deadline: **2027-01-05 23:59 PT**. We target submission on **Jan 3** to leave buffer.

| # | Dates | Ships | Done when |
|---|---|---|---|
| **M1** | Nov 25–29 | Pi sign-in, server-verified session, 0.01 Pi test contribution on Testnet with txid shown, deployed on Vercel. Mainnet payout spike answered. | A real Testnet payment shows **Verified** with a block-explorer link on the live URL. |
| **M2** | Nov 30–Dec 6 | Circles: create, invite (share dialog), join, slots, round schedule, per-round U2A contributions, ledger with txids, incomplete-payment recovery. | 3 Testnet accounts complete round 1 contributions. |
| **M3** | Dec 7–11 | Payouts: A2U on Testnet (or direct mode), round state machine, reconcile, headless `pnpm e2e` for payouts. | A round pays out automatically; e2e output saved in `docs/evidence/`. |
| **M4** | Dec 12–16 | Trust layer (reliability record, slot rules, late/default states, profiles). Mainnet app: domain validation, PiNet, privacy policy, listing **submitted**. | Kolo is live on Mainnet. |
| **M5** | Dec 17–31 | Real users: seed circles in the Pi communities in Nigeria and the Philippines, fix friction, track retention (contributions on time, week-2 return). | Retention numbers in the README. |
| **M6** | Jan 1–3 | Demo video, judge-ready README, `docs/submission.md`, submission in the Developer Console. | Submitted. |
