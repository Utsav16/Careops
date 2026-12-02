# CareOps — operations platform for on-demand home childcare

A working, end-to-end operations system for an on-demand, at-home childcare business: dispatch with explainable matching, live risk alerts, a hiring funnel, supply planning, a family CRM, support, payouts and insights, plus caregiver and parent apps.

It runs entirely in the browser on **fictional sample data**: over 2,000 bookings across 4.5 months, about 34 caregivers, 700+ families and around 290 applicants in Bengaluru. The sample is rebuilt each day, so exact numbers vary slightly. Nothing is sent anywhere.

## Open it

Double-click `index.html`. It works in Chrome, Edge and Firefox, with no install, no server and no internet.

The demo always opens at **10:30 AM today** with realistic problems already staged. The clock then runs in real time.

## What's inside, and the problem each part solves

| Screen | What it does | The problem it answers |
|---|---|---|
| **Control tower** | Live KPIs, a ranked "needs attention" list with one-click fixes, a cluster map and an activity feed | Mornings spent chasing caregivers by phone |
| **Dispatch** | A board of every visit, and an explained match score for each caregiver: continuity, distance, rating, workload. Auto-assign does the hardest requests first. | Parents ask for the same caregiver while supply grows slowly |
| **Booking drawer** | Late, at-risk and backup banners, a backup list showing arrival times, a visit code, WhatsApp message templates and a full timeline | Caregiver no-shows and last-minute swaps |
| **Schedule** | Every caregiver's day, with travel, shifts, leave and gaps | Seeing capacity at a glance |
| **Caregivers** | Verification, 48-hour training, ratings, repeat families, an availability editor, and leave that automatically re-matches affected visits | Trust, and keeping supply healthy |
| **Hiring pipeline** | The funnel (roughly 7% pass), drop-off reasons, source quality, a stage board, the baby-care skills test (choking, safe sleep, never give medicine) and training tracking | Strict screening lets only a small share of applicants through |
| **Supply planner** | 7-day coverage by cluster and time slot, borrow-or-hire actions, a growth planner and expansion readiness | Bookings grow faster than caregiver onboarding |
| **Families** | Status (active, at risk, lapsed), lifetime value, usual caregiver, favourite and blocked caregivers, notes, and a win-back flow | Keeping the rebook rate high |
| **Support inbox** | WhatsApp-style threads, first-response timers, and quick replies that know the context | WhatsApp-first support |
| **Payouts** | Weekly pay (hourly + travel + 5★ bonus), mark as paid, CSV export | Caregiver trust and retention |
| **Insights** | Growth, rebooking (including after a new caregiver), on-time trend, demand heatmap, why bookings were lost | Numbers for leadership and fundraising |
| **Caregiver app** | Phone UI in English, ಕನ್ನಡ and हिंदी: start travel, check in with the visit code, activity log, finish, running late, can't make it, earnings, referrals | Field reliability and safety |
| **Parent app (simulator)** | Request with transparent pricing, track live, see the visit code, read the summary, rate | Shows the full flow end to end |

Every action updates every screen, including other open windows (they sync through local storage).

## 2-minute demo script

1. **0:00 Control tower.** "It's 10:30 in the morning and a handful of things are critical." Point at the KPI row: a rebook rate of about 72%, and nearly as high even after a new caregiver.
2. **0:15 A late caregiver.** Click the top alert. The drawer explains when she left and how long the trip is. Click **Running late → 10 min**, then **Copy update for parent** in the toast.
3. **0:30 A backup.** Click the "Backup caregiver needed" alert. Show the list: who can go, why each is ranked, and when they can arrive. Assign one, then copy the swap message.
4. **0:45 The same caregiver.** Click the "Needs a caregiver … asked for … again" alert. The best match carries the **Family favourite** and **Served this family N×** labels. Assign.
5. **1:00 Auto-assign.** Click **Auto-assign** and show the preview: newborn and backup requests are matched first. Click **Assign**.
6. **1:10 Caregiver app.** Open it from the sidebar. Click **Start travel**, then **I have arrived**, then enter the code. Switch to ಕನ್ನಡ. "Every tap updates ops live."
7. **1:25 Hiring.** Show the funnel (roughly 1 in 14 make it through) and the referral insight. Open an applicant at the skills test to show the choking, safe-sleep and no-medicine questions.
8. **1:40 Supply planner.** The newest cluster, Bellandur, shows red shortages. Scroll to the growth planner: it shows how many caregivers 5,000 bookings a month needs, and how far short today's hiring pace falls.
9. **1:55 Close.** "That's the full loop: request, match, visit, rating, and the numbers behind it."

**Tip:** open the parent app in a second window beside the ops console. A request made there appears on the Dispatch board instantly.

## Demo controls

- **Top bar:** `+15m` / `+1h` moves the demo clock forward. Caregivers leave, check in and finish on their own; the staged problems wait for you. **Simulate request** creates a realistic incoming booking.
- **Settings:** reset the demo to 10:30 AM, turn the field simulation on or off, export or import JSON, export bookings as CSV, and edit prices, pay rates, dispatch rules and matching weights.
- **Deep links:** `index.html?open=late` (also `backup`, `repeat`, `newborn`, `urgent`, `risk`) opens that staged booking. `?ov=newBooking` or `?ov=autoassign` opens that dialog.

## Hosting

The app is static files, so any static host works (GitHub Pages, Netlify, Cloudflare Pages). All data is fictional and stays in the visitor's browser.

## Tests

- `node tests/engine.test.js` runs about 50 checks on the engine, seed and store: no double-booking, skills and shift rules, the rebook rate, the scenarios, and every action.
- Open `index.html?selftest` for an 80-step click-through of the real UI. It uses separate storage and never touches the demo data. The result appears in the tab title.

## How it's built

Plain HTML, CSS and JavaScript, with no frameworks, no build step and no third-party code. Charts are hand-built SVG, with a colour-blind-safe palette checked by a validator. Each chart has a table view and keyboard-accessible tooltips. All user text is escaped.

```
index.html
css/styles.css
js/util.js      helpers: dates, formatting, seeded random numbers, CSV
js/geo.js       Bengaluru clusters and the travel-time model
js/engine.js    matching, dispatch risk, forecasting, funnel, metrics (pure functions)
js/seed.js      deterministic 4.5-month simulation + the 10:30 AM scenario
js/store.js     state, persistence, cross-tab sync, demo clock, every action
js/ui.js, js/charts.js, js/app.js   UI framework, charts, router
js/views/*      ops screens
js/apps/*       caregiver and parent phone apps
tests/          Node tests + in-browser self-test
```

## What a production version would add

A backend and database with roles and login, the WhatsApp Business API for real messages, payments (UPI), live location and traffic-aware ETAs, push notifications, audit logs, and compliance with India's DPDP Act for children's data. The engine's rules for matching, risk and forecasting carry over as they are.

All prices, pay rates and translations are placeholders; have a native speaker review the Kannada and Hindi.

---

Built by Utsav Gohat.
