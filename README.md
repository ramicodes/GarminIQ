# Cadurel

Your training and recovery trends. Formerly GarminIQ; the repository, web address and internal identifiers keep the old name.

Personal health and fitness analytics dashboard. Includes a PostgreSQL/Prisma model, reproducible correlated demo data, private sign-in with a password or Google, a Garmin Personal API connection, scheduled daily sync, and responsive overview, activities, health trends, and calendar views.

## Requirements

- Node.js 26.x (Vercel runtime is pinned to its supported 26.x line)
- PostgreSQL
- A Garmin Personal API key

## Getting started

1. Install packages and run `npm run setup`. It makes `.env` from `.env.example` with new values for `NEXTAUTH_SECRET`, `GARMIN_TOKEN_ENCRYPTION_KEY` and `CRON_SECRET`, and never changes an existing `.env`. Back up the encryption key separately; losing it means adding your Garmin API key again.
2. Set `DATABASE_URL` in `.env` to an empty PostgreSQL database.
3. Create the database tables and start the app. `npm run db:seed` before the last line adds an optional sample account:

   ```sh
   npm run db:migrate:deploy
   npm run dev
   ```

4. Open `/register` to create an app account, then `/sign-in` to return. Dashboard routes require a Cadurel account.

Local development allows registration by default. In production, public registration is closed unless `ALLOW_PUBLIC_REGISTRATION=true` is explicitly set. The API enforces the same gate as the registration page.

For private production setup, keep `ALLOW_PUBLIC_REGISTRATION` unset or false and set `OWNER_BOOTSTRAP_TOKEN` to a unique secret generated with `openssl rand -base64 32`, then open `/owner-setup` over HTTPS. The page and API are unavailable whenever public registration is enabled. The first successful account creation atomically claims a unique PostgreSQL row; concurrent or later submissions cannot create another bootstrap owner. The route returns 404 when the token is absent or the claim is used. Remove the environment variable after setup. The token is compared in constant time and is never stored. If the owner account is later lost, recovery requires trusted database administration; the bootstrap claim is intentionally not deleted with an account.

To try the seeded sample profile, set `DEMO_USER_PASSWORD` to a unique password of at least 12 characters in `.env` **before** running the seed command. The sample account is `demo@garminiq.local`; the password is stored as a hash, never printed, and never committed. Without that optional setting the seeded profile cannot be signed into.

## Google sign-in

Optional. Create an OAuth client of type "Web application" in Google Cloud with the redirect address `<NEXTAUTH_URL>/api/auth/callback/google`, and set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Without both, no Google button is shown. Cadurel asks only for name and email.

- **Existing accounts:** the owner adds Google in **Settings > How you sign in**, after giving their password. The password keeps working.
- **Matching** (`lib/google-sign-in.ts`): an account is found by Google's permanent ID, never by email. A Google account nobody has added creates an account only while public registration is open or when its confirmed email is invited.
- **Invitations** (`lib/invitations.ts`): while sign-ups are closed, the owner can invite up to 100 people by email in **Settings > Invite people**. They join with **Continue with Google**; Cadurel sends no email. The owner is the account made in owner setup, or the first account. Deleting an account also deletes its invitation.
- **Accounts without a password:** deleting data needs a Google sign-in from the last 10 minutes. A browser that is already signed in to Google can pass this check, so it is weaker than a password.

## Garmin Personal API connection

Create a key on the Personal API Key page in Garmin Connect account settings. Garmin shows it once and lets you choose 30, 90, 180 or 365 days of validity. Then open **Settings** in Cadurel, paste the key and select the same validity. Settings shows these steps, open until Garmin is connected (`components/dashboard/garmin-key-guide.tsx`).

- **Storage:** Garmin access tokens last 24 hours and cannot be refreshed, so Cadurel stores the API key encrypted with AES-256-GCM and exchanges it for a new token when needed. The key is sent only to Garmin and never logged. Disconnecting deletes the key and token but keeps imported data. You can also revoke the key in Garmin Connect.
- **Daily sync:** `vercel.json` schedules `/api/cron/garmin-sync` at 05:00 UTC (09:00 in Dubai). It needs `CRON_SECRET`. On another host, send a daily `GET` with `Authorization: Bearer <CRON_SECRET>`.
- **Recent days:** each sync re-reads the last seven days, and reaches back to the last synced day after an absence. **Sync data** runs the same sync on demand.
- **History:** a new connection imports the past 365 days with the first daily syncs. **Import full history** in Settings works back from today to the oldest data Garmin has, in ranges of up to 28 days with progress saved after each. It ends when Garmin refuses older dates or after two years without readings. Daily sync continues an unfinished import.
- **Archive:** imported data has no expiry unless the user sets one (see [Your data](#your-data)), and no sync deletes it. Besides the values shown in the app, `garmin_records` keeps Garmin's complete daily summary, sleep, HRV and activity-list rows as JSON. Later syncs add or update values, but a value Garmin stops sending never erases a stored one. Activity rows can include the start location. Minute-by-minute data and FIT files are not kept. The archive is only as durable as the database, so keep provider backups on.
- **Gaps:** if Garmin fails to return one data source, the affected days are recorded, shown in Settings and retried up to five times. Missing values stay missing rather than becoming zero.
- **Warnings:** the dashboard shows a notice when a sync fails, the key is within seven days of expiring, or nothing has synced for two days.

To check the requests against your own account without a database, run `GARMIN_API_KEY=... npm run garmin:check`. It prints field names, counts and dates without sleep or HRV, never readings or credentials.

## Google Health connection

Optional, for people without a Garmin key. Garmin Connect shares readings with Health Connect on the phone, the Google Health app uploads them, and Cadurel reads them once a day. It was checked with one person's Garmin data on Android; iPhone is untested.

- **Setup:** create a Google Cloud project apart from the sign-in one, turn on the Google Health API, and add an OAuth client of type "Web application" with the redirect address `<NEXTAUTH_URL>/api/google-health/callback`. Set `GOOGLE_HEALTH_CLIENT_ID` and `GOOGLE_HEALTH_CLIENT_SECRET`. Without both, nothing is shown.
- **Google's limits:** while the project is in testing, only listed test users can connect and [their access ends after 7 days](https://support.google.com/cloud/answer/15549945). Once published without Google's review, people see a warning and 100 can connect in total.
- **What arrives** (`lib/google-health/records.ts`): sleep, resting heart rate, steps and workouts that Garmin Connect recorded. Readings of the phone and other apps are left out, because they would count the same steps again. Garmin records that cover the same time are counted once. HRV, sleep score, stress and Body Battery do not arrive.
- **Sync** (`lib/google-health/sync.ts`): the daily job and **Sync data** read the last seven days, or back to the newest day that had readings, then work through the past year. **Import the past year again** helps when the phone uploaded older days later.
- **One source per account:** an account uses Garmin or Google Health, never both, because every workout would be stored twice. To change, delete the imported data first.
- **Access:** read-only. The refresh token is stored encrypted with `GARMIN_TOKEN_ENCRYPTION_KEY`. Disconnecting or deleting data also withdraws the access at Google.

## Demo

`/demo` shows the whole dashboard to anyone, without an account, using an invented person. Nothing under it reads the database or the session.

- **Data** (`lib/demo/data.ts`): about three years of readings, workouts and experiments, calculated from fixed rules and counted back from today. Alerts and answers come from the app's own code. `lib/demo/demo.test.ts` checks that they tell the same story on any day.
- **Pages:** `/dashboard/*` and `/demo/*` share the views in `components/dashboard/views`. Each takes a `Viewer` (`lib/viewer.ts`); the demo's (`lib/demo/viewer.ts`) offers only the reads those pages make. A new query in a shared view needs support there. Use `AppLink` for links between dashboard pages, so that they stay inside the demo.
- **Assistant:** never offered here (`assistant: false` in the demo's `Viewer` and layout), and its API answers only signed-in accounts on the allow list, so visitors can't spend on the AI key.
- **Actions:** check-ins are not saved. Looking back at an earlier change works, from the address. Sync, acknowledge, stop and delete are hidden.
- **Setup** (`/demo/setup`): how to run your own copy with your own Garmin key. Keep it in step with [Getting started](#getting-started).

## Public pages

`/` describes the app to visitors and sends signed-in users to the dashboard. `/privacy` holds the privacy policy. It returns 404 in production, and nothing links to it, until every value in `POLICY_FACTS` in `lib/site.ts` is filled in; in development it shows the gaps highlighted. The app's name and tagline come from `APP_NAME` and `APP_TAGLINE` in the same file. Update the policy whenever the app stores new data or shares it with another provider.

## Your data

Each user controls their own data under **Settings > Your data**.

- **Retention** (`lib/retention.ts`): no time limit (the default, stored as null), 90 days, 180 days or 1 year. A limit covers daily metrics, activities, alerts, sync gaps and Garmin's original rows, but not the profile. Choosing one that would delete stored data shows how much and asks first. It is applied on saving and then by the daily job, so it needs `CRON_SECRET`. Syncs and imports fetch nothing older than the limit.
- **Download** (`/api/data/export`): one JSON file, streamed, with everything stored about the account except the password hash and Garmin credentials.
- **Deletion** (`/api/data/delete`): either the imported data, which also disconnects Garmin so the next sync cannot restore it, or the whole account. Both need the password, or a fresh Google sign-in for accounts without one, and take effect immediately. An import running at that moment is stopped.
- **Backups:** deleted rows remain in the database provider's backups until those expire. On Neon that is the project's history window (Settings > Postgres) plus any snapshots.

What is encrypted: the Garmin API key and access token are encrypted by the app with AES-256-GCM, and passwords are bcrypt hashes. Health data, profile, name and email are ordinary columns, protected by the database provider's storage encryption and TLS, not by the app. The data is linked to an account, so it is not anonymized.

## Dashboard views

- **Today** (`/dashboard`): readiness with its last 60 days around a ring, recent-week summaries, tested patterns, recent sessions, and alerts. See [How insights are calculated](#how-insights-are-calculated).
- **Training** (`/dashboard/activities`): training time by sport per week or month, running distance by calendar year with a picture to share (`lib/running-years.ts`), records, runs of similar distance over three years, and a searchable session list. A session opens beside similar sessions and the next morning's readings (`lib/training.ts`).
- **Trends** (`/dashboard/trends`): HRV, resting heart rate, time asleep, sleep score, steps or stress over 30 days, 90 days, a year or the full history, with the usual range on each day and training below (`lib/trends.ts`).
- **Weekly** (`/dashboard/weekly`): the last finished Monday-to-Sunday week against the 60 days before it, with training, alerts and a paragraph for the chosen goal. Earlier weeks can be opened. Fixed rules write it; no AI is involved.
- **Guide** (`/dashboard/metrics`): for each reading, what it is, the newest value, the 7-day average against the person's usual range, the trend, and what the evidence supports. Readiness signals and alerts link to the matching section. Update optional age, height (cm), weight (kg), sex, training background, main goal, and time zone (Asia/Dubai by default), which decides the day that workouts and readings belong to; BMI is derived and is not stored.
- **Calendar** (`/dashboard/calendar`): any stored month or year, coloured by training or by one reading against the usual range, with a day panel for readings, sessions and alerts (`lib/calendar.ts`). The profile that shapes the Guide is edited in Settings.

Each view is scoped to the signed-in Cadurel user. Seed rows are available for the optional `demo@garminiq.local` sample account.

The Metric guide links current CDC sleep/activity/BMI guidance, MedlinePlus resting-heart-rate reference information, Garmin's Body Battery description, an AASM/Sleep Research Society adult sleep consensus statement, the FDA's pulse-oximeter limitations, and Peter Attia's *Outlive* page as a clearly separated clinician's longevity perspective. It does not infer a universal HRV target or turn Garmin scores into diagnoses or lifespan predictions.

## Assistant

**Ask** (`/dashboard/assistant`) is a conversation about the person's own data. It is hidden unless the account's email is in `ASSISTANT_ALLOWED_EMAILS` and `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` is set, because each question is billed to that key. The demo and new accounts therefore can't use it.

- **Agreement:** nothing is sent until the person agrees on the page, which names the provider. Changing the provider asks again. Turning it off deletes the conversations.
- **What the model gets** (`lib/assistant-context.ts`): the app's own conclusions about today, and read-only tools for daily readings, averages per week, month or year, and sessions. It never gets a name, email, location or Garmin credential. The rules for its answers are in `lib/assistant.ts`.
- **Acting on advice:** the model can suggest one experiment per answer. It opens the normal start page filled in, and nothing is saved until the person starts it.
- **Storage** (`lib/assistant-store.ts`): questions and answers are kept, but not the readings looked up for them. They are in the download, and go with the imported data, the retention limit or the account.
- **Limits:** 40 questions a day per account and 25 per conversation. Set a spending limit with the provider as well.
- **Models:** `lib/assistant-model.ts` names them.

## How insights are calculated

Everything is compared with the person's own history. Nothing here is a clinical threshold.

- **Baseline** (`lib/baseline.ts`): the mean and spread of the 60 days before the day being judged, for HRV (on a log scale), resting heart rate, sleep score and time asleep. It needs 21 readings. Impossible readings are ignored and outliers more than 3.5 robust spreads from the median are left out. The usual range is 1.5 spreads either side.
- **Readiness** (`lib/readiness.ts`): starts at 70, a typical day, and adds or subtracts points for each signal's distance from its baseline: 7 points per spread for HRV, 5 each for sleep score and resting heart rate, and 3 for time asleep. One signal counts for at most 3 spreads below or 1.5 above usual. Body Battery is not used because Garmin sends its latest value, which depends on the time of the sync.
- **Recovery trend** (`lib/readiness.ts`): replaces readiness when the past 60 days hold no HRV and no sleep score, as with Google Health. It starts at 70 too, with 10 points per spread each for resting heart rate and time asleep, and the same limits.
- **Alerts** (`lib/alerts.ts`): checked after each sync and after a history import. One type covers a 7-day median outside the usual range on the unfavourable side; the other a night when at least two of HRV, resting heart rate and sleep are 2.5 spreads off. Alerts can be acknowledged and are resolved when the change passes.
- **Guide comparisons** (`lib/guide.ts`): a 7-day average, from at least 4 readings, counts as higher or lower only when it is further from the usual level than ordinary variation explains: about 1.05 spreads with 7 readings and 1.2 with 4. The aim is that about 1 ordinary week in 20 is flagged for one signal. That depends on how alike neighbouring days are, which was measured on one person's data (`WEEK_SIMILARITY`), so it is approximate. The trend compares the last two 28-day averages in the same way. Today's steps and stress are left out because the day isn't over, and Body Battery is never compared.
- **Weekly summary** (`lib/weekly.ts`): uses the same comparison. The headline needs two of HRV, resting heart rate and sleep to agree. Training counts as clearly more or less from 30% above or below the average of the 8 weeks before.
- **Tested patterns** (`lib/relationships.ts`): four fixed questions over up to a year, using Spearman correlation on each day's difference from the surrounding month. Intervals allow for neighbouring days resembling each other and for testing four questions. A link is reported only when the interval excludes zero, and it does not show cause.

The weights and limits are design choices tested on simulated data, not validated medical measures.

## Production deployment (Vercel + managed PostgreSQL)

- `vercel.json` explicitly selects Next.js and `package.json` pins Vercel builds/functions to its supported Node.js 26.x line, matching the linked project's current setting. Configure `DATABASE_URL` with the managed PostgreSQL provider's serverless-compatible pooled connection string for application traffic; follow that provider's guidance for connection limits and TLS.
- Configure `NEXTAUTH_SECRET` as a unique random secret and `NEXTAUTH_URL` as the exact HTTPS deployment origin. Configure `GARMIN_TOKEN_ENCRYPTION_KEY` as a base64-encoded random 32-byte key. Back up the encryption key securely: replacing or losing it makes existing Garmin tokens unusable.
- The `npm run build` script runs `prisma generate` before `next build`, and Next output tracing includes generated `.prisma/client` assets for server routes. Keep this generation step if overriding the Vercel build command. Run `npm run db:migrate:deploy` once per release from a trusted deployment job with the production database URL. Do not use `npm run db:migrate` (`prisma migrate dev`) against production.
- Prisma 6.19.3's config package pins vulnerable `deepmerge-ts` and `effect` releases; the package overrides retain Prisma 6.19.3 while selecting `deepmerge-ts` 8.0.2 and `effect` 3.22.1. Recheck and remove these overrides when Prisma updates its pinned dependencies.
- Never run `npm run db:seed` in production. The seed program refuses to run when `NODE_ENV=production`.
- Keep `ALLOW_PUBLIC_REGISTRATION` unset or false for a private deployment. Provision the owner through `/owner-setup` with a one-time `OWNER_BOOTSTRAP_TOKEN`; remove the token after the unique database claim is created.
- Sign-in, public registration, and owner setup use shared PostgreSQL fixed-window counters (15 minutes): login is limited to 10 attempts per email and 60 per client IP; registration to 3 per email and 10 per IP; owner setup to 3 per email and 5 per IP. Keys are HMAC-SHA-256 digests using `NEXTAUTH_SECRET`; raw email addresses and IPs are not stored in the limiter table. The counter write is an atomic PostgreSQL upsert, not process memory, so Vercel instances/regions share limits. Counters are opportunistically pruned after expiry. This limiter fails closed if PostgreSQL or `NEXTAUTH_SECRET` is unavailable. Vercel overwrites `X-Forwarded-For` with the public client address; deployments behind another proxy must preserve a trusted proxy chain. A Vercel Firewall rule on `/api/auth/*` can add upstream protection, but its counters are per-region and are supplementary.
- Before enabling public sign-up, add email verification for password accounts and account recovery, and publish the privacy notice. The current app does not provide the first two.
- Provision encrypted backups and point-in-time recovery with an explicit retention policy, restrict database and Vercel project access, and verify restore procedures. Health records are user-scoped in queries; the database provider remains responsible for storage encryption and backup security.
- Set `CRON_SECRET` to at least 16 random letters and numbers for daily sync. Vercel applies changes to it on the next deployment.

Required production variables: `DATABASE_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `GARMIN_TOKEN_ENCRYPTION_KEY`. `OWNER_BOOTSTRAP_TOKEN` is temporarily required for initial private owner setup; remove it afterward. `ALLOW_PUBLIC_REGISTRATION` is an explicit opt-in; `CRON_SECRET` is required for daily sync. Google sign-in needs `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Google Health needs `GOOGLE_HEALTH_CLIENT_ID` and `GOOGLE_HEALTH_CLIENT_SECRET`. The assistant needs `ASSISTANT_ALLOWED_EMAILS` and a provider key. Do not set local demo credentials in production.

Apply the additive auth-security migration before deploying code that uses it. Its PostgreSQL counter uses `INSERT ... ON CONFLICT DO UPDATE`; PostgreSQL documents this as an atomic insert-or-update outcome under concurrency ([PostgreSQL](https://www.postgresql.org/docs/16/sql-insert.html)). Vercel's request-header documentation confirms that it overwrites `X-Forwarded-For` to prevent client IP spoofing ([Vercel](https://vercel.com/docs/headers/request-headers)); Node runtime and framework selection are pinned in the project configuration ([Vercel runtime versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions), [vercel.json](https://vercel.com/docs/project-configuration/vercel-json)).

Readiness and anomaly summaries are informational, illustrative signals—not medical advice. The included readiness calculation is a transparent comparison with personal history, not a clinically validated measure.

## Useful commands

- `npm run typecheck`
- `npm test`
- `npm run test:db` (needs a migrated PostgreSQL database in `DATABASE_URL`)
- `npm run build`
- `npm run db:studio`

## License

[MIT](LICENSE): you may use, change and share the code, as long as you keep the copyright and license notice. Each person still needs their own Garmin key, under Garmin's terms.
