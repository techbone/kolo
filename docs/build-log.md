# Build log

Each time the Pi rails or our own code surprise us, log it here: the dead end, the path chosen, and the test that guards it. This becomes the README's "hard problem" section and the launch thread.

## 2026-11-25: Kickoff

- **Rules surprise:** Pi Next only accepts **Mainnet** apps. The SDK docs say A2U (app-to-user) payments are **Testnet-only**. A savings circle needs payouts, so this is the biggest risk. Layered plan: escrow via A2U → direct pay with on-chain verification → Soroban contract. See ARCHITECTURE.md §4.
- **Scaffold surprise:** `create-next-app` makes an initial commit with the *global* git identity, which here is the work account. We deleted that history and re-initialised with the personal identity set locally.
- **Open question for the M1 spike:** what unlocks A2U for a Mainnet app wallet? Answer goes here.

## 2026-11-25: Sessions are header tokens, not cookies

- **Dead end avoided:** a cookie session. The Pi desktop sandbox runs the app inside an iframe on `sandbox.minepi.com`, where browsers increasingly block third-party cookies, so sign-in would silently "work" and then every API call would return 401.
- **Path chosen:** after `/v2/me` verifies the Pi token, the server returns an iron-session sealed token (12h TTL). The client keeps it in memory and sends `Authorization: Bearer`. Pi apps re-authenticate on every load anyway.
- **Guard:** `requireUser()` also re-checks that the sealed `piUid` matches the DB row.

## 2026-11-25: Never trust createPayment arguments

- The client builds the `createPayment` call, so it controls the amount and metadata. Before approving, the server re-fetches `GET /v2/payments/:id` and checks the user, network, amount (in integer units) and metadata against the server-side intent.
- We count a payment as done only when `developer_completed && transaction_verified && transaction != null`.
- **Guard:** `src/lib/pi/verify.test.ts`, 9 cases, including a tampered amount, someone else's payment, and a Mainnet payment hitting a Testnet app.

## 2026-12-25: Pi gates both directions of app payments on Mainnet

- **Dead end:** taking contributions into a Kolo wallet and paying the pot out. Pi's Launch docs require Core Team approval for an app to receive Pi on Mainnet, and a separate application to pay out ("selected mainnet apps"). Twelve days before the deadline, that's a bet on two reviews.
- **It was also the wrong design:** an app wallet would have made Kolo the collector it claims to remove.
- **Path chosen:** members pay each other directly, and Kolo verifies on the public blockchain. No key, no approval, no custody.
- **Guard:** `src/lib/pi/chain.test.ts` and `pnpm e2e`, which finds a real transfer on live Testnet.

## 2026-12-25: The check that could have made someone pay twice

- Two simultaneous "I've paid" checks recorded the transfer once, but the slower one saw it as already counted and answered "no matching payment". A member could reasonably have paid again.
- **Fix:** after any attempt, re-read the contribution and answer from that.
- **Guard:** `pnpm e2e` sends both checks at once and requires both to say verified.

## 2026-12-25: Addresses carry a checksum

- Horizon returned 400 for a made-up address. People send money to the address Kolo shows, so it now validates the checksum before saving one.

## 2026-12-25: People forget to report payments

- **Problem:** only the payer could trigger a check, so someone who paid and never came back was shown as having missed. That is unfair, and the record is the whole deterrent.
- **Path chosen:** read the recipient's transfers instead of the payer's. One request covers every member, and anyone in the circle opening it triggers the check.
- **Guard:** `pnpm e2e` deletes the recorded payment, has a different member open the circle, and requires it to be found and credited to the right person.

## 2026-12-25: The test that needed a busy network

- The end-to-end test took its addresses from the last 200 Testnet payments. In a quiet spell those were nearly all one account, so it could not run. It now looks further back, and a run with no checks no longer overwrites the saved evidence.

## 2026-12-25: What if Pi doesn't share the wallet address?

- Every circle depends on the address, and Pi's docs list it for the browser SDK but not for `/me`. We can't confirm it until a real sign-in.
- **Path chosen:** if it's missing, the member pastes it from Pi Wallet. A wallet that can't be linked no longer blocks sign-in either.
- **Guard:** `pnpm e2e` rejects a mistyped address, one linked to someone else, and a swap while a circle is running.

## 2026-12-25: A daily job that may run twice

- Vercel can deliver the same scheduled run more than once, or skip one. Reminders are therefore claimed in the database before they are sent, one per person per day, and the claim is released if Pi rejects the batch.
- If the blockchain can't be read, the job reminds nobody in that circle.
- **Guard:** `pnpm e2e` runs the job twice at once and expects one recorded payment. Sending through Pi still needs a real API key to test.
