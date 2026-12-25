# Kolo

<!-- Cover screenshot of the real UI goes here at M4 -->

![tests](https://img.shields.io/badge/tests-40%20passing-1F6B4A) ![rails](https://img.shields.io/badge/rails-Pi%20Testnet-1F6B4A) ![stack](https://img.shields.io/badge/stack-Next.js%2016-111) ![hackathon](https://img.shields.io/badge/Pi%20Next-2026-111)
<!-- live-<url> badge added once true -->

### Ajo where nobody can run away with the money.

Kolo is a savings circle (ajo, esusu, susu, paluwagan, chama) on Pi. Each round, members pay the person collecting directly, Pi wallet to Pi wallet. Kolo sets the turns, checks every payment on the public Pi blockchain, and keeps a record of who pays on time. It never holds anyone's Pi.

**Watch the demo** (soon) · **Live app** (soon) · [Verify it yourself](#verify-it-yourself-in-60-seconds) · [Architecture](ARCHITECTURE.md) · [Run it locally](#run-it-locally)

## Demo

_Video (≤ 3:00) is added at M6._

## Verify it yourself in 60 seconds

```bash
pnpm install && pnpm test          # 40 tests
pnpm build && pnpm e2e             # 20 checks against the live Pi Testnet blockchain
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
| Prove it | Nothing. Kolo finds the payment when any member opens the circle | Public Pi blockchain (Horizon) |

## Architecture

See [ARCHITECTURE.md](ARCHITECTURE.md).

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
| Wallet address | Pi SDK in the browser | Simplified: Pi's `/me` docs don't list it, so the server can't confirm it |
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

## Known limitations and disclosure

Built for the **Pi Next hackathon (2026)**. First commit: 2026-11-25. Scaffolded with `create-next-app` (MIT). Amounts are in Pi only. Nothing here is financial advice.
