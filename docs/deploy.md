# Deploying Kolo

One repo, two Vercel projects. Pi fixes the network when an app is registered, and the Testnet and Mainnet apps must use different domains.

| | Testnet | Mainnet |
|---|---|---|
| Vercel project | `kolo-testnet` | the public name, not starting with "pi" |
| Turso database | `kolo-testnet` | `kolo-mainnet` |
| Local env file (never committed) | `.env.testnet` | `.env.mainnet` |
| Pi app | Staging (Testnet) | Production (Mainnet) |

## 1. Database

Create it in Turso, in US East (Virginia) to sit near Vercel's default region. Put `DATABASE_URL` and `DATABASE_AUTH_TOKEN` in the env file, then create the tables:

```bash
ENV_FILE=.env.testnet pnpm db:push
```

## 2. Vercel

Import the GitHub repo as a new project and set these for Production:

| Variable | Value |
|---|---|
| `PI_NETWORK` | `testnet` or `mainnet` |
| `NEXT_PUBLIC_PI_SANDBOX` | `false` |
| `SESSION_PASSWORD` | `openssl rand -base64 32`, different for each project |
| `CRON_SECRET` | `openssl rand -hex 24`, different for each project |
| `DATABASE_URL`, `DATABASE_AUTH_TOKEN` | from Turso |
| `PI_API_KEY` | optional; turns on reminders |
| `PI_VALIDATION_KEY` | from Pi, in step 3 |

`PI_NETWORK` and `NEXT_PUBLIC_PI_SANDBOX` are read at build time, so redeploy after changing them. `vercel.json` schedules the daily job for 07:00–07:59 UTC.

## 3. Pi Developer Portal

1. Set the app's URL to the Vercel domain.
2. Copy the validation key into `PI_VALIDATION_KEY` and redeploy. Check that `https://<domain>/validation-key.txt` shows it, then verify in the portal. Leave it in place afterwards.
3. Open the app in Pi Browser and sign in.

## 4. Check it

- [ ] `/` loads, and shows "Testnet, no real Pi" only on Testnet
- [ ] Sign-in works in Pi Browser and "Members pay you at G…" appears
- [ ] Create a circle, share the invite, join from a second phone, start it
- [ ] Pay in Pi Wallet, return to Kolo, and see the payment verified
- [ ] `curl -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/daily` returns counts
- [ ] `ENV_FILE=.env.mainnet pnpm stats` shows the real numbers
