# Kolo — Architecture

> **Thesis:** Ajo where nobody can run away with the money.

## 1. Pitch

Kolo is a savings circle (ajo / esusu / susu / chama / paluwagan / hụi / arisan / tanda / committee) that runs on Pi. A group agrees on an amount and a schedule, and everyone puts in each round. One member takes the whole pot each round until everyone has had a turn.

**What's different.** Kolo removes the two ways a circle traditionally fails:

1. **The collector disappears with the pot.** In Kolo no person holds the money. Members pay each other wallet to wallet, and every payment is a Pi transaction with a public hash.
2. **A member collects early, then stops paying.** On Mainnet a Pi wallet requires KYC, which makes throwaway accounts hard (Pi sign-in does not itself report KYC status, so Kolo does not claim it). Each member carries a **reliability record** across all their circles, and the payout order uses it, so a stranger has to earn an early slot.

**Why now / why Pi:**
- No savings-circle app exists on Pi. We found zero GitHub repos, and the closest product, ThriftHub, runs on naira and Paystack.
- Pi's biggest communities all have a savings-circle tradition: Nigeria, the Philippines, Vietnam, Indonesia, India and Pakistan.
- Pi's core team has said escrow and subscription-style contracts are its priority use cases.

## 2. Problem (playbook gate)

| | |
|---|---|
| **Who** | A market trader in Lagos in a 10-person weekly ajo run by an *alajo* (collector). Or an office group in Manila running a paluwagan. |
| **Today's workaround** | Cash or bank transfers to the collector, tracked in a notebook or WhatsApp group. The collector takes a fee, often one contribution per cycle. Trust is personal, so groups stay small and local. |
| **Cost** | (a) The collector loses or takes the money: [Kubwa, 2022](https://dailytrust.com/thrift-collector-in-dilemma-over-depositors-money-spent-on-sons-surgery/), [Lagos, 2017](https://www.pulse.ng/story/mmm-woman-flees-after-losing-customers-n45m-to-ponzi-scheme-2024080104315859266). (b) The fee: [one day's contribution a month](https://dailytrust.com/adashe-the-daily-monthly-contributions-changing-lives/) for daily collectors. (c) Defaults after early payout: **not yet sourced**. |
| **Outside evidence** | Naira ajo apps exist (Ajo, ThriftHub, Launchpad.ng coverage), which shows demand. In the Philippines, the NBI investigated an [alleged P1 billion paluwagan scam](https://www.philstar.com/nation/2024/01/10/2324673/nbi-probes-p1-billion-paluwagan-scam) in 2024. |
| **Sponsor removal test** | Remove Pi and three things vanish: identity (KYC'd one-human-one-account), the payment rail, and the public transaction proof. The core flow stops working. |

## 3. Capability map

Each flow is listed with the Pi rail behind it. Everything runs on real Testnet or Mainnet; nothing is mocked.

| Flow | Pi capability | Exact call |
|---|---|---|
| Sign in | Pi Authentication | `Pi.authenticate(['username','wallet_address'])`, verified by `GET /v2/me` |
| Pay a member | Pi Wallet | A wallet-to-wallet transfer on the Pi blockchain |
| Verify a payment | Pi blockchain | `GET api.mainnet.minepi.com/accounts/{payer}/payments` |
| Remind members | In-app notifications | `POST /v2/in_app_notifications/notify`, opt-in, one per person per day |
| SDK payment check | Pi Payments (Testnet only) | `/check`: `Pi.createPayment` → `/approve` → `/complete` |
| Invite members | Native share | `Pi.openShareDialog(title, message)` with the PiNet invite URL |
| Rich invite links | PiNet | `<sub>.pinet.com` subdomain with OG metadata |
| Listing | Developer Portal | Domain validation key at `/validation-key.txt`, privacy policy, Mainnet listing |

## 4. How money moves (decided 2026-12-25)

**Members pay each other directly. Kolo never holds Pi.** The round's payers send Pi from their own wallet to the recipient's wallet, and Kolo confirms each transfer on the public Pi blockchain.

Why not route payments through Kolo's wallet, as first planned? [Pi's Launch docs](https://developers.minepi.com/docs/build-first-app/Launch) put two approvals in the way on Mainnet:

- **Receiving** (U2A) needs an Incoming Multisig Wallet approved by the Pi Core Team. "The review process can take time."
- **Paying out** (A2U) needs a separate Outgoing Wallet application, and is "currently available only for testnet apps and selected mainnet apps".

Direct pay needs neither. It also makes the thesis literally true: with an app wallet, Kolo itself would have been the collector.

| | Direct pay |
|---|---|
| Match rule | Same sender, same recipient, native Pi, exact amount, successful, after the round opened, not already counted |
| Cost | The payer leaves Kolo to pay in Pi Wallet. Nobody has to report a payment: Kolo looks for it whenever any member opens the circle |
| What Kolo can't do | Force a payment, refund one, or stop someone who has collected from leaving. The payment record is the deterrent |
| Known limit | Pi's `/me` docs don't list the wallet address, so it comes from the SDK in the browser. It is checksum-checked, unique per account, and locked while a circle is running |

**Later:** if Pi approves the wallets, one-tap payment through the SDK can be added. `/check` already exercises that path on Testnet.

## 5. System overview

```mermaid
flowchart LR
  subgraph PB[Pi Browser]
    UI[Kolo]
    W[Pi Wallet]
  end
  API[Route handlers on Vercel]
  DB[(Turso / libSQL)]
  Pi[Pi Platform API]
  Chain[Public Pi blockchain<br/>Horizon API]
  UI -- sign in --> API
  API -- verify token: GET /v2/me --> Pi
  W -- member pays member --> Chain
  UI -- I've paid, check now --> API
  API -- read the payer's transfers --> Chain
  API --> DB
```

**Deployments.** One repo, two Vercel projects, because Pi fixes the network per app and requires the Testnet and Mainnet apps to use different domains. Each has its own Turso database and environment variables, so test circles never mix with real ones. Sign-in is first tested from localhost through the Pi Sandbox, which needs no deployment.

## 6. Components

- `src/lib/ledger/`: pure rules for amounts, schedule, turn order and payment records.
- `src/lib/pi/chain.ts`: reads and matches transfers on the public blockchain.
- `src/lib/pi/platform.ts`, `client.ts`: Pi Platform API and browser SDK.
- `src/lib/circles/service.ts`: create, join, start, find payments.
- `src/lib/circles/view.ts`: what one person sees of a circle. Pure, shared by real circles and `/example`.
- `src/lib/reminders/`: the daily job. Finds payments in every running circle, then reminds people who opted in.
- `src/components/`: session, home, new circle, circle screen.

## 7. Data model

Amounts are integers in micro-Pi (1 Pi = 10,000,000). See `src/db/schema.ts`.

- `users`: Pi uid, username, wallet address (unique), reminders on or off
- `circles`: name, invite code, organiser, amount, cadence, size, status, network, start time, and the circle it continues
- `memberships`: circle, user, slot (turn to collect)
- `contributions`: one row per **verified** transfer, with a unique blockchain operation id
- `reminder_log`: one row per person per day, so a job delivered twice sends once
- `payments`: Pi SDK payments, used only by `/check`

Rounds, due dates and payment records are derived, never stored, so they can't drift from the facts.

## 8. Key rules

- **Turn order:** fewest missed payments, then fewest late, then most on time. On a tie the organiser collects last, then earliest to join goes first.
- **Joining:** capacity is checked inside the insert, so two people can't take the last place.
- **Starting:** a conditional update, so a double tap starts once.
- **Finding payments:** opening a circle, or returning to it, checks the five newest unsettled rounds for every member. The button does the same for one round.
- **Leaving:** only before the start. If the organiser leaves, the circle is cancelled.
- **Repeating:** once every round is over, any member can open the next circle. A unique link to the old one means there is only ever one.
- **Reminders:** on the day a round opens, on its last day, and for three days after a missed payment. If the blockchain can't be read, nobody is reminded, because a wrong reminder could make someone pay twice.
- **Checking a payment:** unique indexes on the blockchain operation and on circle + round + payer.

## 9. Stack and why

| Choice | Why |
|---|---|
| Next.js 16 (App Router) + TypeScript | Playbook default; one deploy for the UI and API on Vercel's free tier |
| Tailwind v4 | Comes with the scaffold; design tokens live in `globals.css` |
| Drizzle + libSQL (Turso) | Zero-setup local SQLite file, free hosted tier, typed schema |
| iron-session | Sealed session token sent in a header, because iframes in Pi Browser block cookies |
| Vitest | Fast unit tests for the ledger logic |

## 10. Out of scope

- Fiat in any form: no naira, pesos, prices or off-ramp. This is a listing rule.
- Interest, lending, credit scores sold to third parties.
- In-app chat (WhatsApp exists; we share invite links into it).
- Any login other than Pi.
- Smart-contract escrow: Pi's own subscription contract is still Testnet-only.

## 11. Milestones (replanned 2026-12-25)

Deadline: **2027-01-05 23:59 PT = 2027-01-06 08:59 Lagos**. Target: submit by **Jan 4**.

| Dates | Ships | Needs |
|---|---|---|
| Done | Sign-in, circles, direct pay, blockchain checks, payment records, automatic payment finding, public example, leaving and repeating circles, wallet fallback, reminders, listing images and text, privacy page, repo pushed, logo | |
| Dec 25–27 | Deployed, real sign-in and a real circle on Testnet | Vercel, Turso, Pi app |
| Dec 28–30 | Mainnet app, domain validation, PiNet, logo, listing submitted, first real circles (daily, small) | KYC, 3 to 5 real people |
| Dec 31–Jan 3 | Fixes from real use, demo video, README | Circle members |
| Jan 4 | Submit | |
