# CareOps — operations platform for on-demand home childcare

[![tests](https://github.com/Utsav16/Careops/actions/workflows/tests.yml/badge.svg)](https://github.com/Utsav16/Careops/actions/workflows/tests.yml)
[![live site](https://img.shields.io/badge/live-utsav16.github.io%2FCareops-e8772e)](https://utsav16.github.io/Careops/)

Three connected apps for running a babysitting / home-childcare service, on one free backend:

- An **ops console** for the team.
- A **parent app** for booking.
- A **caregiver app** for the people who do the visits.

Everything updates live: when a parent books, the request pops up in the ops console within a second.

## Open the apps

| App | Who it's for | Link |
|---|---|---|
| **Home** | Overview and connection status | https://utsav16.github.io/Careops/ |
| **Ops console** | The operations team (laptop) | https://utsav16.github.io/Careops/ops/ |
| **Parent app** | Parents (phone) | https://utsav16.github.io/Careops/parent/ |
| **Caregiver app** | Caregivers (phone) · English, ಕನ್ನಡ, हिंदी | https://utsav16.github.io/Careops/caregiver/ |

On a phone, open the parent or caregiver app and choose **Add to Home screen** to install it like an app.

> The screenshots below use fictional names and data generated for documentation. The live system starts empty.

## Ops console

![Control tower: today's numbers, a ranked "needs attention" list with one-click fixes, and a live cluster map](docs/screenshots/ops-control-tower.png)

| Dispatch board | Booking with ranked caregivers |
|---|---|
| ![Dispatch board](docs/screenshots/ops-dispatch.png) | ![Booking drawer](docs/screenshots/ops-booking.png) |
| **Schedule** | **Insights** |
| ![Schedule](docs/screenshots/ops-schedule.png) | ![Insights](docs/screenshots/ops-insights.png) |
| **Caregivers** | **Settings** |
| ![Caregivers](docs/screenshots/ops-caregivers.png) | ![Settings](docs/screenshots/ops-settings.png) |

## Parent app

| Home | Book | Track & visit code | Summary & rating |
|---|---|---|---|
| <img src="docs/screenshots/parent-home.png" width="200" alt="Parent home"> | <img src="docs/screenshots/parent-book.png" width="200" alt="Booking"> | <img src="docs/screenshots/parent-track.png" width="200" alt="Tracking with visit code"> | <img src="docs/screenshots/parent-summary.png" width="200" alt="Visit summary and rating"> |

## Caregiver app

| Today | ಕನ್ನಡ | Visit code | Visit in progress | Earnings |
|---|---|---|---|---|
| <img src="docs/screenshots/caregiver-today.png" width="160" alt="Today"> | <img src="docs/screenshots/caregiver-kannada.png" width="160" alt="Kannada"> | <img src="docs/screenshots/caregiver-code.png" width="160" alt="Visit code entry"> | <img src="docs/screenshots/caregiver-visit.png" width="160" alt="Visit in progress"> | <img src="docs/screenshots/caregiver-earnings.png" width="160" alt="Earnings"> |

## What each app does

**Ops console** (`ops/`)
- **Control tower:** today's numbers, a ranked "needs attention" list (late caregivers, unassigned visits, waiting messages) with one-click fixes, and a live map.
- **Dispatch:** a board of every visit, with caregiver suggestions ranked by continuity, distance, rating and fair workload, plus auto-assign.
- **Schedule, Caregivers, Hiring pipeline, Supply planner, Families, Support inbox, Payouts, Insights.**
- **Settings:** team members and invite codes, service areas, prices, caregiver pay and dispatch rules.

**Parent app** (`parent/`)
- Sign up, add children, and book 3, 6 or 9 hours at a clear price.
- See who is coming and get a 4-digit **visit code**.
- Follow the visit live, read the summary and rate it.
- Message the team.

**Caregiver app** (`caregiver/`)
- Today's visits with a **leave-by** time.
- **Start travel**, then check in with the code the parent reads out.
- Log the visit and finish.
- **Running late** and **Can't make it** buttons alert the team at once.
- Schedule, earnings and paid weeks, messages and training tips, in three languages.

## How a visit flows

1. **Request:** a parent requests a time, or the team adds a WhatsApp or phone booking. The server checks the hours and sets the price.
2. **Alert:** the request appears in the ops console **instantly**, with an alert.
3. **Assign:** the team assigns the best-ranked caregiver. The parent sees who is coming, and the caregiver sees the visit, straight away.
4. **Arrive:** the caregiver taps **Start travel**, then types the **visit code** the parent reads out at the door. The code is never sent to the caregiver's phone, and check-in locks after 5 wrong tries.
5. **Finish and rate:** the caregiver logs the visit and finishes it. The parent reads the summary and rates the visit.
6. **Pay:** caregiver pay builds up per visit (hourly rate + travel + 5★ bonus). Each week the team marks payouts as paid, and they show in the caregiver's app.

## Set up your own

You need a free [Supabase](https://supabase.com) project and a static host such as GitHub Pages. In short:

1. In Supabase **SQL Editor**, run the two files in [`supabase/migrations/`](supabase/migrations), in order. Optionally run [`supabase/seed.sql`](supabase/seed.sql) for 14 Bengaluru service areas.
2. Put your **Project URL** and **publishable key** in [`shared/config.js`](shared/config.js).
3. Publish the repo with GitHub Pages: **Settings → Pages → main / root**.
4. Open `/ops/`, create an account, and make yourself admin with `select private.make_admin('you@example.com');`.

The full walkthrough, with screenshots of what to expect and fixes for common hiccups, is in **[docs/setup.md](docs/setup.md)**.

## Documentation

| Guide | What's inside |
|---|---|
| [docs/setup.md](docs/setup.md) | Step-by-step setup: Supabase, sign-in settings, publishing, first admin, troubleshooting |
| [docs/user-guide.md](docs/user-guide.md) | How the team, parents and caregivers use each app day to day |
| [docs/how-it-works.md](docs/how-it-works.md) | Architecture, security model, live updates, data and tests |

## Built with

- **Front end:** plain HTML, CSS and JavaScript. No framework and no build step; it works on any static host.
- **Backend:** [Supabase](https://supabase.com): Postgres with row-level security, database functions for every parent and caregiver action, email sign-in, and Realtime for live updates.
- **Tests:** about 90 Node checks against real Postgres compiled to WebAssembly ([PGlite](https://pglite.dev)), plus about 55 browser checks that click through all three apps in headless Chrome or Edge. GitHub Actions runs both on every push.

```bash
cd tests && npm ci && npm test && npm run test:e2e
```

## Project structure

```
index.html                 home page: links to the three apps, backend status
ops/                       ops console (js/app.js, js/store.js, js/sync.js, js/views/*)
parent/                    parent app
caregiver/                 caregiver app (English, Kannada, Hindi)
shared/                    config.js, design system (css/), shared code (js/), icons, supabase-js (vendor/)
supabase/migrations/       database: tables, security rules, server functions, live updates
supabase/seed.sql          optional Bengaluru service areas
docs/                      guides and README screenshots
tests/                     Node tests, browser end-to-end tests, screenshot generator
.github/workflows/         CI
```

## Roadmap

- WhatsApp and SMS notifications (today the ops console has ready-to-copy WhatsApp messages).
- Online payments for parents (UPI) and automatic payouts.
- Phone-number OTP sign-in, Play Store packaging (Trusted Web Activity), live GPS tracking.
- A native-speaker review of the Hindi and Kannada text.

---

Built by Utsav Gohat.
