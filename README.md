# Kolo

<!-- Cover screenshot of the real UI goes here at M4 -->

![rails](https://img.shields.io/badge/rails-Pi%20Testnet-1F6B4A) ![stack](https://img.shields.io/badge/stack-Next.js%2016-111) ![hackathon](https://img.shields.io/badge/Pi%20Next-2026-111)
<!-- tests-N passing · live-<url> badges added once true -->

### Ajo where nobody can run away with the money.

Kolo is a savings circle (ajo, esusu, susu, paluwagan, chama) on Pi. Members sign in with Pi and pay each round with Pi payments, and the pot goes to the next member in line. Every contribution and payout is a real Pi transaction with a public hash. No collector holds the money, and every member is a KYC-verified human with a reliability record.

**Watch the demo** (soon) · **Live app** (soon) · [Verify it yourself](#verify-it-yourself-in-60-seconds) · [Architecture](ARCHITECTURE.md) · [Run it locally](#run-it-locally)

## Demo

_Video (≤ 3:00) is added at M6._

## Verify it yourself in 60 seconds

_Filled in from M1: `pnpm test`, `pnpm e2e`, and block-explorer links for real transactions._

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

| Capability | What the user does | Pi calls behind it |
|---|---|---|
| Sign in | Taps "Continue with Pi" | `Pi.authenticate` → `GET /v2/me` |
| Contribute | Pays a round | `Pi.createPayment` → `/approve` → `/complete` |
| Payout | Receives the pot on their turn | A2U `POST /v2/payments` → signed tx → `/complete` |

## Architecture

See [ARCHITECTURE.md](ARCHITECTURE.md).

## The hard problem

_Written from `docs/build-log.md` once we've hit it._

## What's real vs simplified

| Capability | Backed by | Status |
|---|---|---|
| Pi sign-in | Pi Platform API | In progress (M1) |

## Engineering decisions

_From the build log._

## Run it locally

```bash
pnpm install
cp .env.example .env.local   # fill in PI_API_KEY and SESSION_PASSWORD
pnpm db:push
pnpm dev
```

Then open `https://sandbox.minepi.com` (with the Developer Portal development URL set to `http://localhost:3000`) and authorize the sandbox from the Pi app: **Pi Utilities → Authorize Sandbox**.

## Known limitations and disclosure

Built for the **Pi Next hackathon (2026)**. First commit: 2026-11-25. Scaffolded with `create-next-app` (MIT). Amounts are in Pi only. Nothing here is financial advice.
