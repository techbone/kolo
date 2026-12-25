<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Kolo — agent rules

Kolo is a savings circle (ajo/esusu) on Pi Network, built for the Pi Next hackathon. Deadline: **2027-01-05 23:59 PT**. Read `ARCHITECTURE.md` before changing anything structural, and keep it updated when decisions change.

## Pi platform rules (listing requirements: breaking these gets the app rejected)

- **Pi authentication is the only login.** No email, phone, or OAuth.
- **Pi-only amounts.** Never show or store fiat: no ₦, $, or "≈ value".
- **No redirects to external sites.** Invite sharing goes through `Pi.openShareDialog`.
- **Collect the minimum data:** Pi uid, username, and wallet address (only for payouts).
- **The domain or app name must not start with "pi".** Don't use Pi logos beyond what the trademark guidelines allow.

## Pi integration gotchas

- **Kolo never holds Pi.** Circle payments go wallet to wallet and are verified on the public blockchain (`src/lib/pi/chain.ts`). Receiving or paying out through an app wallet on Mainnet needs Pi Core Team approval. See ARCHITECTURE.md §4. The SDK payment notes below apply to `/check` only.
- The SDK lives at `https://sdk.minepi.com/pi-sdk.js` and must be loaded on every page. Call `Pi.init({ version: "2.0", sandbox })`. `sandbox` comes from `NEXT_PUBLIC_PI_SANDBOX`; it must be `false` in production.
- **Never trust user identity from the client.** Verify the access token with `GET https://api.minepi.com/v2/me` (`Authorization: Bearer <token>`).
- Server calls use `Authorization: Key ${PI_API_KEY}`. Only the server talks to `/v2/payments/*`.
- **Credit a contribution only after** `/complete` returns 200 **and** `GET /v2/payments/:id` shows `status.transaction_verified`. Never on approval, and never because a dialog closed.
- On approval, re-fetch the payment and check its amount, metadata and user against the server-side intent. The client can tamper with `createPayment` arguments.
- A user can have only **one incomplete payment**. `onIncompletePaymentFound` must always be handled: complete the payment if it has a txid, cancel it if it doesn't.
- **A2U:** one open app-to-user payment at a time, so serialize payouts. The app wallet seed is a server-only secret.
- The network (Testnet or Mainnet) is fixed when an app is registered. There are separate apps and separate API keys for each.

## Money

- Amounts are integers in micro-Pi (`1 Pi = 10_000_000`). Use `src/lib/ledger/amount.ts`, and never do float math on money.
- State transitions are guarded by conditional updates (`WHERE status = 'funded'`), never read-then-write.

## Next.js 16 notes

- `cacheComponents` is on. Anything that reads `cookies()` or the session must render inside `<Suspense>`, and cookies are only **set** in route handlers or server functions.
- `params`, `searchParams`, `cookies()` and `headers()` are all async.

## Design rules (the UI must not look AI-generated)

Reference feel: Linear, Stripe, Phantom. Restrained, confident, dense where it helps.

- **Type:**
  - Headings use **Schibsted Grotesk**, tracking `-0.02em` on large sizes.
  - Body text uses **Inter**.
  - Numbers, amounts, Pi usernames and tx hashes use **Geist Mono** with tabular figures (`font-mono tabular-nums`).
  - Type scale: 12 / 14 / 16 / 20 / 28 / 40.
- **Palette:**
  - Warm neutrals plus **one accent**, Kolo green `--accent` (`#1F6B4A` light, `#4FB386` dark).
  - Status colours are used only for status: amber `--warn` for late, red `--danger` for defaulted or failed.
  - **No purple**, to avoid confusion with Pi's brand. No gradients, glow, glassmorphism, or gradient text.
  - Dark mode is designed separately (warm ink `#0E0F0C`, not inverted).
- **Layout:**
  - 4px spacing scale.
  - Radius 6px for controls, 10px for cards.
  - Hairline 1px borders (`--line`) instead of shadows; the one shadow allowed is on dialogs.
- **Icons:** Lucide only, 16px, `stroke-width 1.75`. No emoji as icons, no sparkles.
- **Copy:** plain and specific. Write "Round 3 of 10 · due Fri", never "Unlock the power of community savings". Never use "seamless", "revolutionize" or "next-gen".
- **Money states:**
  - Always show named steps (Approve → Sign → Confirm → Verified).
  - Show the txid in mono with a block-explorer link.
  - Every list has an empty state, a loading state and an error state.
- **Mobile first.** The app lives in Pi Browser on phones. Design at 375px wide, with tap targets at least 44px.
- Before calling a screen done, ask: would anyone guess an AI made this? If yes, fix it.

## Workflow

- Commits are short, lowercase conventional commits (`feat: add circle invite`), with no body and **no Co-Authored-By or "Generated with" lines**.
- Commit and push each finished piece on its own, so the history shows the work as it happened. Never backdate or split work artificially.
- Git identity is personal and set locally, never globally (`musaawwaletudaye@gmail.com`). Remote: `git@github-personal:techbone/kolo.git`.
- Log every surprise from the Pi rails in `docs/build-log.md`: the dead end, the path chosen, and the test that guards it.
- Run `pnpm test`, `pnpm lint` and `pnpm typecheck` before committing. Run `pnpm build && pnpm e2e` after touching circles or payments.
