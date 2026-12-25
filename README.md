# GarminIQ

Personal health and fitness analytics dashboard. Includes a PostgreSQL/Prisma model, reproducible correlated demo data, private email/password sign-in, a Garmin Personal API connection, an authenticated webhook adapter, and responsive overview, activities, health trends, and calendar views.

## Requirements

- Node.js 26.x (Vercel runtime is pinned to its supported 26.x line)
- PostgreSQL
- Garmin Connect Developer Program Personal API credentials and partner documentation for your account

## Getting started

1. Copy `.env.example` to `.env` and set `DATABASE_URL`.
2. Set `NEXTAUTH_SECRET` to a random secret and keep it outside source control. For local development, set `NEXTAUTH_URL=http://localhost:3000`.
3. Set `GARMIN_TOKEN_ENCRYPTION_KEY` to a base64-encoded, randomly generated 32-byte key. Keep it outside source control and back it up separately; losing it makes stored access tokens unrecoverable.
4. Install packages, generate the Prisma client, create the database schema, and load demo data:

   ```sh
   npm install
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   npm run dev
   ```

5. Open `/register` to create an app account, then `/sign-in` to return. Dashboard routes require a GarminIQ account.

Local development allows registration by default. In production, public registration is closed unless `ALLOW_PUBLIC_REGISTRATION=true` is explicitly set. The API enforces the same gate as the registration page.

For private production setup, keep `ALLOW_PUBLIC_REGISTRATION` unset or false and set `OWNER_BOOTSTRAP_TOKEN` to a unique secret generated with `openssl rand -base64 32`, then open `/owner-setup` over HTTPS. The page and API are unavailable whenever public registration is enabled. The first successful account creation atomically claims a unique PostgreSQL row; concurrent or later submissions cannot create another bootstrap owner. The route returns 404 when the token is absent or the claim is used. Remove the environment variable after setup. The token is compared in constant time and is never stored. If the owner account is later lost, recovery requires trusted database administration; the bootstrap claim is intentionally not deleted with an account.

To try the seeded sample profile, set `DEMO_USER_PASSWORD` to a unique password of at least 12 characters in `.env` **before** running the seed command. The sample account is `demo@garminiq.local`; the password is stored as a hash, never printed, and never committed. Without that optional setting the seeded profile cannot be signed into.

## Garmin Personal API connection

Sign in to GarminIQ, open **Settings → Connect Garmin**, and paste a Personal API key generated from Garmin Connect account settings. The app sends it server-to-server to Garmin's Personal API token endpoint using `Authorization: ApiKey …`, stores only the returned access token encrypted with AES-256-GCM, and does not retain the API key. The key exchange follows Garmin's [GC Developer Program](https://developer.garmin.com/gc-developer-program/) Personal API flow. Personal API access/key creation may depend on Garmin account availability or program eligibility.

Use **Sync data** in the dashboard header to import a bounded seven-day window of daily summaries, sleep, HRV, and up to 20 recent activities. Sync makes read-only Garmin requests, scopes every write to the signed-in GarminIQ user, and upserts by Garmin activity ID/day so it can safely be run again. Missing provider values remain missing rather than being replaced with zero. A partial response is reported as partial; if Garmin returns no records, the app leaves the database unchanged and says so. Expired or rejected tokens require reconnecting in Settings; the app does not silently reauthenticate or retry failed provider requests.

This is **not Garmin Connect browser sign-in**: GarminIQ email/password credentials authenticate you to this app, while the Garmin-issued key authorizes API access. Garmin program approval and provider-issued access are required before using protected Garmin API data or production push/webhook features. No API key, Garmin password, or token is included in source or logs.

## Dashboard views

- **Overview:** readiness heuristic, recent-week summaries, recovery trends, recent sessions, and anomaly alerts. Readiness appears only when the day has both a sleep score and HRV. Synced readings are not checked for anomalies yet.
- **Activities:** searchable and type-filtered personal activity list.
- **Health trends:** select HRV, sleep score, resting heart rate, steps, or body battery and a 7/30/90-day range.
- **Metric guide:** view public-health ranges, Garmin score limitations, separate longevity-clinician perspective, and recent readings in profile context. Update optional age, height (cm), weight (kg), and time zone (Asia/Dubai by default), which decides the day that workouts and readings belong to; BMI is derived and is not stored.
- **Calendar:** browse months and inspect daily activity and health details.

Each view is scoped to the signed-in GarminIQ user. Seed rows are available for the optional `demo@garminiq.local` sample account.

The Metric guide links current CDC sleep/activity/BMI guidance, MedlinePlus resting-heart-rate reference information, Garmin's Body Battery description, an AASM/Sleep Research Society adult sleep consensus statement, the FDA's pulse-oximeter limitations, and Peter Attia's *Outlive* page as a clearly separated clinician's longevity perspective. It does not infer a universal HRV target or turn Garmin scores into diagnoses or lifespan predictions.

## Garmin integration boundary

`lib/garmin/personal-api.ts` implements the documented Garmin Personal API key-to-access-token exchange. The legacy RFC 5849 OAuth 1.0a signer in `lib/garmin/oauth.ts` is not used for this Personal API connection.

`POST /api/garmin/webhook` currently implements this **application adapter envelope**, not a claim about Garmin's wire format:

```json
{ "type": "ping" }
```

```json
{ "type": "push", "eventId": "stable-event-id", "payload": { "providerPayload": "..." } }
```

The endpoint requires `Authorization: Bearer <GARMIN_WEBHOOK_BEARER_TOKEN>`, accepts JSON bodies up to 1 MiB, answers pings without persistence, and stores push payloads idempotently by `eventId`. Confirm Garmin's actual notification envelope and delivery-authentication mechanism in your issued partner docs; adapt the boundary before registering production callbacks if they differ. Raw push payloads are retained for integration work and are not yet mapped into biometric records.

## Production deployment (Vercel + managed PostgreSQL)

- `vercel.json` explicitly selects Next.js and `package.json` pins Vercel builds/functions to its supported Node.js 26.x line, matching the linked project's current setting. Configure `DATABASE_URL` with the managed PostgreSQL provider's serverless-compatible pooled connection string for application traffic; follow that provider's guidance for connection limits and TLS.
- Configure `NEXTAUTH_SECRET` as a unique random secret and `NEXTAUTH_URL` as the exact HTTPS deployment origin. Configure `GARMIN_TOKEN_ENCRYPTION_KEY` as a base64-encoded random 32-byte key. Back up the encryption key securely: replacing or losing it makes existing Garmin tokens unusable.
- The `npm run build` script runs `prisma generate` before `next build`, and Next output tracing includes generated `.prisma/client` assets for server routes. Keep this generation step if overriding the Vercel build command. Run `npm run db:migrate:deploy` once per release from a trusted deployment job with the production database URL. Do not use `npm run db:migrate` (`prisma migrate dev`) against production.
- Prisma 6.19.3's config package pins vulnerable `deepmerge-ts` and `effect` releases; the package overrides retain Prisma 6.19.3 while selecting `deepmerge-ts` 8.0.2 and `effect` 3.22.1. Recheck and remove these overrides when Prisma updates its pinned dependencies.
- Never run `npm run db:seed` in production. The seed program refuses to run when `NODE_ENV=production`.
- Keep `ALLOW_PUBLIC_REGISTRATION` unset or false for a private deployment. Provision the owner through `/owner-setup` with a one-time `OWNER_BOOTSTRAP_TOKEN`; remove the token after the unique database claim is created.
- Sign-in, public registration, and owner setup use shared PostgreSQL fixed-window counters (15 minutes): login is limited to 10 attempts per email and 60 per client IP; registration to 3 per email and 10 per IP; owner setup to 3 per email and 5 per IP. Keys are HMAC-SHA-256 digests using `NEXTAUTH_SECRET`; raw email addresses and IPs are not stored in the limiter table. The counter write is an atomic PostgreSQL upsert, not process memory, so Vercel instances/regions share limits. Counters are opportunistically pruned after expiry. This limiter fails closed if PostgreSQL or `NEXTAUTH_SECRET` is unavailable. Vercel overwrites `X-Forwarded-For` with the public client address; deployments behind another proxy must preserve a trusted proxy chain. A Vercel Firewall rule on `/api/auth/*` can add upstream protection, but its counters are per-region and are supplementary.
- Before enabling public sign-up, add email verification/account recovery and publish a privacy notice plus user data export/deletion process. The current app does not provide these controls.
- Provision encrypted backups and point-in-time recovery with an explicit retention policy, restrict database and Vercel project access, and verify restore procedures. Health records are user-scoped in queries; the database provider remains responsible for storage encryption and backup security.
- `GARMIN_WEBHOOK_BEARER_TOKEN` is optional and should be configured only after confirming Garmin's actual webhook authentication and event format in your partner documentation. The current endpoint accepts an app-specific envelope, not a verified Garmin production callback.

Required production variables: `DATABASE_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `GARMIN_TOKEN_ENCRYPTION_KEY`. `OWNER_BOOTSTRAP_TOKEN` is temporarily required for initial private owner setup; remove it afterward. `ALLOW_PUBLIC_REGISTRATION` is an explicit opt-in; `GARMIN_WEBHOOK_BEARER_TOKEN` is optional and not needed for read-only API sync. Do not set local demo credentials in production.

Apply the additive auth-security migration before deploying code that uses it. Its PostgreSQL counter uses `INSERT ... ON CONFLICT DO UPDATE`; PostgreSQL documents this as an atomic insert-or-update outcome under concurrency ([PostgreSQL](https://www.postgresql.org/docs/16/sql-insert.html)). Vercel's request-header documentation confirms that it overwrites `X-Forwarded-For` to prevent client IP spoofing ([Vercel](https://vercel.com/docs/headers/request-headers)); Node runtime and framework selection are pinned in the project configuration ([Vercel runtime versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions), [vercel.json](https://vercel.com/docs/project-configuration/vercel-json)).

Readiness and anomaly summaries are informational, illustrative signals—not medical advice. The included readiness calculation is a simple transparent heuristic, not a clinically validated measure.

## Useful commands

- `npm run typecheck`
- `npm test`
- `npm run test:db` (needs a migrated PostgreSQL database in `DATABASE_URL`)
- `npm run build`
- `npm run db:studio`
