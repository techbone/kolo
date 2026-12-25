# Kolo

<p>
  <img src="docs/listing/1-welcome.png" width="24%" alt="Kolo's welcome screen">
  <img src="docs/listing/2-pay.png" width="24%" alt="Paying a round, wallet to wallet">
  <img src="docs/listing/3-record.png" width="24%" alt="Each member's payment record">
  <img src="docs/listing/4-start.png" width="24%" alt="Starting a circle">
</p>

![tests](https://img.shields.io/badge/tests-45%20passing-1F6B4A) ![rails](https://img.shields.io/badge/rails-Pi%20Testnet-1F6B4A) ![stack](https://img.shields.io/badge/stack-Next.js%2016-111) ![hackathon](https://img.shields.io/badge/Pi%20Next-2026-111)
<!-- live-<url> badge added once true -->

### Ajo where nobody can run away with the money.

Kolo is a savings circle (ajo, esusu, susu, paluwagan, chama) on Pi. Each round, members pay the person collecting directly, Pi wallet to Pi wallet. Kolo sets the turns, checks every payment on the public Pi blockchain, and keeps a record of who pays on time. It never holds anyone's Pi.

**Watch the demo** (soon) · **Live app** (soon) · [Verify it yourself](#verify-it-yourself-in-60-seconds) · [Architecture](ARCHITECTURE.md) · [Run it locally](#run-it-locally)

## Demo

_Video (≤ 3:00) is added at M6._

## Verify it yourself in 60 seconds

```bash
pnpm install && pnpm test          # 45 tests
pnpm build && pnpm e2e             # 32 checks against the live Pi Testnet blockchain
```

No Pi account? `/example` is a circle you can play with: pay a round, or skip a day and see what the others see. The people are made up; the rules and screen are the real ones.

Latest output: [docs/evidence/e2e-testnet.txt](docs/evidence/e2e-testnet.txt). It inserts test users directly and verifies a public transfer between strangers; it is not evidence of Kolo users.

## Contents

- [The problem](#the-problem)
- [What it does](#what-it-does)
- [Architecture](#architecture)
- [The hard problem](#the-hard-problem)
- [What's real vs simplified](#whats-real-vs-simplified)
- [Engineering decisions](#engineering-decisions)
- [Run it locally](#run-it-locally)
- [Known limitations and disclosure](#known-limitations-and-disclosure)

## The problem

A trader in a Nigerian market saves a little every day with a collector, the *alajo*, who writes it in a notebook. It works until the person holding the money doesn't have it.

- In Kubwa, Abuja, contributors who needed school fees and rent learned their collector had [spent their savings on a family member's surgery](https://dailytrust.com/thrift-collector-in-dilemma-over-depositors-money-spent-on-sons-surgery/). (Daily Trust, 2022)
- In Lagos, a collector reportedly [put customers' ajo money into a Ponzi scheme and fled](https://www.pulse.ng/story/mmm-woman-flees-after-losing-customers-n45m-to-ponzi-scheme-2024080104315859266). (Pulse, 2017)
- Honest collectors have a price too: the usual fee is [one day's contribution out of each month](https://dailytrust.com/adashe-the-daily-monthly-contributions-changing-lives/). (Daily Trust, 2026)

Each time, one person holds everyone's money. Kolo removes that person.

## What it does

| Capability | What the user does | Pi behind it |
|---|---|---|
| Sign in | Taps "Continue with Pi" | `Pi.authenticate` → `GET /v2/me` |
| Pay a round | Sends Pi to the member collecting | Pi Wallet transfer |
| Go again | Taps "Start the next circle" when the last round ends | Payment records set the new turns |
| Get reminded | Turns on reminders | `in_app_notifications` |
| Prove it | Nothing. Kolo finds the payment when any member opens the circle | Public Pi blockchain (Horizon) |

## Architecture

```mermaid
sequenceDiagram
  actor Payer
  participant W as Pi Wallet
  participant C as Pi blockchain
  participant K as Kolo
  participant P as Pi Platform
  Payer->>K: Continue with Pi
  K->>P: GET /v2/me (verify the token)
  K-->>Payer: Pay 2 Pi to @ada, with her address
  Payer->>W: Send 2 Pi
  W->>C: Transfer, straight to Ada
  Note over K: Any member opens the circle, or the daily job runs
  K->>C: Read Ada's transfers
  C-->>K: From the payer, exact amount, after the round opened
  K-->>Payer: Verified, with the transaction hash
```

More in [ARCHITECTURE.md](ARCHITECTURE.md).

## The hard problem

**Proving a payment Kolo never touched.** Members pay in Pi Wallet, outside the app, so there is no callback to trust. Kolo reads the payer's transfers from the public blockchain and counts one only if the sender, recipient and amount match exactly, it succeeded, it happened after the round opened, and no other round has used it ([chain.ts](src/lib/pi/chain.ts)).

The worst bug was in the button itself. When two checks ran at once, the payment was recorded once, but the slower check answered "no matching payment". A member could have believed that and paid twice. Every check now answers from the saved record, and the [end-to-end test](scripts/e2e.ts) fires both at once.

## What's real vs simplified

| Capability | Backed by | Status |
|---|---|---|
| Payment checks | Live Pi blockchain | Real, tested on Testnet |
| Turns, records, invites | Kolo's database | Real |
| Example circle (`/example`) | Same rules and screen as real circles | Made-up people and payments, labelled as such |
| Pi sign-in | Pi Platform API | Built, not yet run with a real Pi account |
| Wallet address | Pi SDK in the browser | Simplified: Pi's `/me` docs don't list it, so the server can't confirm who owns it. If Pi doesn't share it, the member pastes it |
| Payment reminders | Pi in-app notifications and a daily job | The job is tested; sending is built but not yet run with a real API key |
| Making someone pay | Nothing | Not built: the payment record is the deterrent |

## Engineering decisions

- **No app wallet.** Taking payments into a Kolo wallet would have made Kolo the collector it is meant to replace. It also needs [Pi's approval in both directions](https://developers.minepi.com/docs/build-first-app/Launch).
- **Whole numbers for money.** Amounts are stored in units of 0.0000001 Pi, never as decimals.
- **Rounds and records are calculated, not stored.** They come from the start date and the verified payments, so they can't drift from the facts.
- **No cookies.** Pi loads apps in an iframe, where cookies can be blocked, so the session travels in a header.

The dead ends are in the [build log](docs/build-log.md).

## Run it locally

```bash
pnpm install
cp .env.example .env.local   # fill in SESSION_PASSWORD
pnpm db:push
pnpm dev
```

Then open `https://sandbox.minepi.com` (with the Developer Portal development URL set to `http://localhost:3000`) and authorize the sandbox from the Pi app: **Pi Utilities → Authorize Sandbox**.

| Variable | Required | What it's for |
|---|---|---|
| `SESSION_PASSWORD` | Yes | Seals session tokens; at least 32 characters |
| `PI_NETWORK` | Yes | `testnet` or `mainnet` |
| `NEXT_PUBLIC_PI_SANDBOX` | Yes | `true` only for the desktop Sandbox |
| `DATABASE_URL`, `DATABASE_AUTH_TOKEN` | Hosted only | Turso; defaults to a local file |
| `PI_VALIDATION_KEY` | Hosted only | Proves the domain to Pi |
| `CRON_SECRET` | Hosted only | Protects the daily job |
| `PI_API_KEY` | No | Reminders and the Testnet payment check |

To put it online, follow [docs/deploy.md](docs/deploy.md).

### Layout

```
src/lib/ledger/     amounts, schedule, turn order, payment records (pure, unit-tested)
src/lib/pi/         Pi sign-in, Platform API, blockchain reader
src/lib/circles/    create, join, start, find payments, repeat; the public example
src/lib/reminders/  the daily job and its messages
src/app/            pages and API routes
src/components/     screens
scripts/            end-to-end test, usage stats, API key check
docs/               build log, evidence, listing, demo script
```

## Known limitations and disclosure

Built for the **Pi Next hackathon (2026)**. First commit: 2026-11-25. Scaffolded with `create-next-app` (MIT). Amounts in the app are in Pi only.

- Kolo can't force a payment or refund one. Someone can still collect early and stop paying; the record is the deterrent.
- Kolo can't prove who owns a wallet address. It checks the address is valid, allows one account per address, and locks it while a circle runs.
- If two people owe each other the same amount in two circles, a payment counts toward whichever is checked first.
- API requests aren't rate-limited yet.

Nothing here is financial advice.
