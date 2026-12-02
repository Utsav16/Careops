# CareOps — operations platform for on-demand home childcare

[![tests](https://github.com/Utsav16/Careops/actions/workflows/tests.yml/badge.svg)](https://github.com/Utsav16/Careops/actions/workflows/tests.yml)

Three apps that work together on one free backend:

| App | Who uses it | What it does |
|---|---|---|
| **Ops console** (`ops/`) | The operations team | Dispatch with explainable matching, live risk alerts, schedule, caregivers, hiring pipeline, supply planner, families, support inbox, payouts, insights, settings |
| **Parent app** (`parent/`) | Parents, on their phone | Sign up, add children, book a babysitter at a transparent price, follow the visit live, share the visit code at the door, read the visit summary, rate, message the team |
| **Caregiver app** (`caregiver/`) | Caregivers, on their phone | Today's visits with a leave-by time, start travel, check in with the parent's code, log the visit, running late / can't make it, schedule, earnings, messages. English, ಕನ್ನಡ, हिंदी |

The apps are plain HTML, CSS and JavaScript with no build step. The backend is [Supabase](https://supabase.com) (Postgres, sign-in and database functions), which is free to start with. There is **no sample data**: you start with an empty system and add your own areas, caregivers and families.

## How a visit flows

1. A parent requests a time in the parent app (or the team creates the booking for a WhatsApp or phone request). The server checks the hours and computes the price.
2. The team assigns a caregiver from the ranked suggestions on the Dispatch board.
3. The parent sees who is coming and gets a 4-digit **visit code**.
4. The caregiver taps **Start travel**, then enters the code the parent reads out at the door. The code is never sent to the caregiver's phone, and the server locks check-in after 5 wrong tries.
5. The caregiver logs the visit (fed, nap, activities, a note) and finishes. The parent reads the summary and rates the visit.
6. Pay accrues per visit (hourly rate + travel + 5★ bonus). The team records weekly payouts, which then show in the caregiver's app.

Every change is saved to the database. The ops console refreshes every 8 seconds, and the phone apps every 12–15 seconds.

## Set it up

You need a free [Supabase](https://supabase.com) account and somewhere to host static files (GitHub Pages works). Allow about 15 minutes.

### 1. Create the database

1. In Supabase, create a new project.
2. Open **SQL Editor**, paste the whole of [`supabase/migrations/20261202000000_careops.sql`](supabase/migrations/20261202000000_careops.sql) and click **Run**.
3. Optional: run [`supabase/seed.sql`](supabase/seed.sql) to add 14 Bengaluru service areas (5 live). You can also add areas later in **Ops → Settings → Service areas**.

### 2. Configure sign-in

In **Authentication → Sign In / Providers**, keep **Email** enabled.

- **To try it out**, turn off **Confirm email** so new accounts can sign in straight away.
- **For real use**, keep email confirmation on and set up your own SMTP server under **Authentication → Emails**. Supabase's built-in email is rate-limited and meant for testing.

Under **Authentication → URL Configuration**, set **Site URL** to where you host the apps, for example `https://<user>.github.io/<repo>/`. Then add `https://<user>.github.io/<repo>/**` to **Redirect URLs** so confirmation and password-reset links come back to the right app.

### 3. Connect the apps

Click **Connect** at the top of the Supabase dashboard, or open **Project Settings → API**. Copy the **Project URL** and the **anon / publishable** key into [`shared/config.js`](shared/config.js):

```js
window.CAREOPS_CONFIG = {
  supabaseUrl: 'https://abcdefghijkl.supabase.co',
  supabaseAnonKey: 'eyJhbGciOi…',
};
```

The anon key is designed to be public: the database's row-level security decides what each person can see. **Never use the `service_role` or secret key** in these files. The apps refuse it.

If you leave `config.js` empty, each app opens on a **Connect your backend** screen where you can paste the URL and key. They are saved in that browser only, which is handy for testing.

### 4. Publish

On GitHub, go to **Settings → Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`. The site appears at `https://<user>.github.io/<repo>/`, with the three apps at `ops/`, `parent/` and `caregiver/`. Any static host works the same way (Netlify, Cloudflare Pages, or a plain web server).

### 5. Make yourself the admin

1. Open the ops console (`…/ops/`) and create an account.
2. In Supabase **SQL Editor**, run:

   ```sql
   select private.make_admin('you@example.com');
   ```

3. Reload the ops console.

### 6. Get going

- **Settings:** check service areas, prices, caregiver pay, dispatch rules and your support phone number.
- **Caregivers → Add caregiver.** Open the caregiver, then **Caregiver app → Create invite code**, and send them the message. They open `…/caregiver/`, create an account and enter the code.
- **Parents** open `…/parent/`, sign up and book. Families who already book with you on WhatsApp can be added under **Families**, then given an invite code so their history appears in their app.
- **Teammates:** **Settings → Team → Create invite code.** Admins can invite other admins or ops members.

Invite codes work once and expire after 7 days.

## Security model

- **Row-level security on every table.** Only team members can read or change tables directly.
- **Parents and caregivers only call database functions** (`parent_*`, `cg_*`). Each one checks who is calling and touches only that person's own family or visits. Internal helpers sit in a `private` schema that the API does not expose.
- **The server decides what matters:** booking prices, service hours (7 AM–10 PM, 3/6/9-hour visits, at least 45 minutes ahead), payouts and visit codes.
- **Rate limits:** invite codes (brute-force lockout), booking requests (5 an hour per family), messages (30 an hour).
- **Conflict-safe editing:** every row has a version number. If two people change the same booking at once, the second save is refused and shown the latest version instead of silently overwriting.
- **Browser hardening:** a Content-Security-Policy allows scripts only from the site and connections only to Supabase. All user text is escaped before it is shown.

The system stores personal data, including children's names and dates of birth. Before going live, publish a privacy notice, collect parents' consent, and follow India's Digital Personal Data Protection Act, 2023, or the law where you operate.

## Run the tests

You need Node.js 20 or newer. Chrome or Edge is needed for the browser tests.

```bash
cd tests
npm ci                 # installs PGlite (Postgres compiled to WebAssembly)
npm test               # database rules and functions, ops sync, matching engine
npm run test:e2e       # clicks through all three apps in headless Chrome/Edge
```

- **`npm test`** applies the real migration to a throwaway Postgres (PGlite) and checks it the way the apps use it, as anonymous visitors, strangers, parents, caregivers and staff. It runs 78 checks across:
  - security rules
  - pricing
  - booking rules
  - the visit-code lockout
  - sync conflicts
  - the matching engine
- **`npm run test:e2e`** opens each app against a fresh in-browser database and goes through the real flows: sign up, onboard, book, assign, check in, finish, rate, cancel, messages, invites, settings and every ops screen.
  - Screenshots go to `tests/e2e/out/`.
  - Add `-- --firefox` to also render every screen in Firefox.
  - The browser is driven over a pipe, so no network port is opened.

GitHub Actions runs both suites on every push.

## Project structure

```
index.html                 landing page: links to the three apps, backend status
ops/                       ops console (index.html, js/app.js, js/store.js, js/sync.js, js/charts.js, js/views/*)
parent/                    parent app (index.html, js/api.js, js/app.js, manifest)
caregiver/                 caregiver app (index.html, js/api.js, js/app.js, manifest)
shared/
  config.js                your Supabase URL and anon key
  css/careops.css          design system for all apps
  js/util.js, geo.js       helpers, service-area catalogue and travel-time model
  js/engine.js             matching, dispatch risk, forecasting, metrics (pure functions)
  js/ui.js, auth.js        UI framework, sign-in screens
  js/backend.js            Supabase connection and errors
  vendor/supabase.js       supabase-js 2.120.0 (MIT)
supabase/
  migrations/…_careops.sql schema, row-level security, every server function
  seed.sql                 optional Bengaluru service areas
tests/                     Node tests, PGlite helpers, browser end-to-end harness
```

## Known limits and next steps

- **Notifications:** there are no SMS, WhatsApp or push messages yet; the apps refresh on a timer. The ops console has ready-to-copy WhatsApp messages. Good next steps are the WhatsApp Business API and Supabase Realtime.
- **Payments:** parents are not charged in the app and payouts are recorded, not sent. A UPI or payment gateway integration would close this loop.
- **Sign-in** is email and password. Phone OTP needs an SMS provider, which Supabase supports.
- **App stores:** the parent and caregiver apps install from the browser ("Add to Home screen"). For the Play Store, wrap them as a Trusted Web Activity (for example with Bubblewrap), which also needs PNG icons.
- **One time zone:** service hours use the time zone in Settings (default Asia/Kolkata), and the phones are assumed to be in the same zone.
- **Translations:** the Hindi and Kannada text are first drafts. Have native speakers review them.
- **Supabase free tier:** projects pause after a week without activity and have a 500 MB database. Upgrade before you rely on it.

---

Built by Utsav Gohat.
