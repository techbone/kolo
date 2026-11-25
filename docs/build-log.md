# Build log

Each time the Pi rails or our own code surprise us, log it here: the dead end, the path chosen, and the test that guards it. This becomes the README's "hard problem" section and the launch thread.

## 2026-11-25: Kickoff

- **Rules surprise:** Pi Next only accepts **Mainnet** apps. The SDK docs say A2U (app-to-user) payments are **Testnet-only**. A savings circle needs payouts, so this is the biggest risk. Layered plan: escrow via A2U → direct pay with on-chain verification → Soroban contract. See ARCHITECTURE.md §4.
- **Scaffold surprise:** `create-next-app` makes an initial commit with the *global* git identity, which here is the work account. We deleted that history and re-initialised with the personal identity set locally.
- **Open question for the M1 spike:** what unlocks A2U for a Mainnet app wallet? Answer goes here.
