# Kolo

<!-- Cover screenshot of the real UI goes here at M4 -->

![rails](https://img.shields.io/badge/rails-Pi%20Testnet-1F6B4A) ![stack](https://img.shields.io/badge/stack-Next.js%2016-111) ![hackathon](https://img.shields.io/badge/Pi%20Next-2026-111)
<!-- tests-N passing · live-<url> badges added once true -->

### Ajo where nobody can run away with the money.

Kolo is a savings circle (ajo, esusu, susu, paluwagan, chama) on Pi. Each round, members pay the person collecting directly, Pi wallet to Pi wallet. Kolo sets the turns, checks every payment on the public Pi blockchain, and keeps a record of who pays on time. It never holds anyone's Pi.

**Watch the demo** (soon) · **Live app** (soon) · [Verify it yourself](#verify-it-yourself-in-60-seconds) · [Architecture](ARCHITECTURE.md) · [Run it locally](#run-it-locally)

## Demo

_Video (≤ 3:00) is added at M6._

## Verify it yourself in 60 seconds

```bash
pnpm install && pnpm test          # 35 tests
pnpm build && pnpm e2e             # 17 checks against the live Pi Testnet blockchain
```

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

_A specific saver, their alajo, and what it costs them. See ARCHITECTURE.md §2._

## What it does

| Capability | What the user does | Pi behind it |
|---|---|---|
| Sign in | Taps "Continue with Pi" | `Pi.authenticate` → `GET /v2/me` |
| Pay a round | Sends Pi to the member collecting | Pi Wallet transfer |
| Prove it | Taps "I've paid, check now" | Public Pi blockchain (Horizon) |

## Architecture

See [ARCHITECTURE.md](ARCHITECTURE.md).

## The hard problem

_Written from `docs/build-log.md` once we've hit it._

## What's real vs simplified

| Capability | Backed by | Status |
|---|---|---|
| Payment checks | Live Pi blockchain | Real, tested on Testnet |
| Turns, records, invites | Kolo's database | Real |
| Pi sign-in | Pi Platform API | Built, not yet run with a real Pi account |
| Wallet address | Pi SDK in the browser | Simplified: Pi's `/me` docs don't list it, so the server can't confirm it |
| Making someone pay | Nothing | Not built: the payment record is the deterrent |

## Engineering decisions

_From the build log._

## Run it locally

```bash
pnpm install
cp .env.example .env.local   # fill in SESSION_PASSWORD
pnpm db:push
pnpm dev
```

Then open `https://sandbox.minepi.com` (with the Developer Portal development URL set to `http://localhost:3000`) and authorize the sandbox from the Pi app: **Pi Utilities → Authorize Sandbox**.

## Known limitations and disclosure

Built for the **Pi Next hackathon (2026)**. First commit: 2026-11-25. Scaffolded with `create-next-app` (MIT). Amounts are in Pi only. Nothing here is financial advice.
