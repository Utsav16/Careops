# User guide

How each kind of user works with CareOps day to day. For setting up the system, see [setup.md](setup.md).

## The team: ops console (`/ops/`)

### A normal day
1. **Start at the Control tower.**
   - The KPI row shows today at a glance.
   - **Needs attention** lists what to fix, most urgent first: a caregiver who is late or hasn't left, a visit with no caregiver, a parent waiting for a reply. Each item has a one-click fix: **Call**, **Assign**, **Find backup**, **Log delay**, **Reply**.
   - The pill in the top bar says **Live** when live updates are connected.
2. **Parent requests arrive on their own.** When a parent books in the app, an alert appears in the corner ("New request · Priya S. · Today 2:15 PM") and the Dispatch board updates. Click **Open** to handle it.
3. **Assign on the Dispatch board.**
   - Open a visit to see caregivers ranked by continuity (have they served this family before?), distance, rating and workload, and why anyone else is unavailable.
   - **Auto-assign** matches the hardest requests (newborns, backups) first.
4. **WhatsApp and phone bookings:** click **New booking**, pick the family (or add a new one), the time and the length. The visit gets a visit code automatically.
5. **During visits**, the board follows each caregiver: assigned → on the way → checked in → done.
   - If a caregiver taps **Running late** or **Can't make it**, the visit turns red in Needs attention.
   - **Find backup** lists who can still get there in time.
6. **Support inbox:** messages from the parent and caregiver apps land here. Replies appear in their app instantly.
7. **Payouts (weekly):** review each caregiver's visits, hours and 5★ bonus, then **Mark as paid**. Send the money from your bank or UPI app; the paid week then shows in the caregiver's app.

### Setting things up
- **Caregivers:**
  - **Add caregiver** records their skills, languages, area, ID and police verification dates, and training hours.
  - **Caregiver app → Create invite code** links them to the app.
  - **Leave** blocks dates and moves affected visits to "needs caregiver".
- **Families:**
  - **Add family** for WhatsApp customers.
  - **Parent app → Create invite code** gives them the app with their history.
  - Families can have **favourite** or **blocked** caregivers.
- **Settings:**
  - Team and invite codes.
  - Service areas: **live** takes bookings; **next** means waitlist only.
  - Prices, same-day, newborn and sibling surcharges.
  - Caregiver pay and dispatch rules: maximum hours per day, buffer between visits, longest trip.
  - Matching weights, brand name and support phone number.

Changes save automatically. If two teammates edit the same booking at the same moment, the second one is told and shown the latest version instead of overwriting the first.

## Parents: parent app (`/parent/`)

1. **Sign up** with email and a password. One email address is one account.
2. **Tell us about your home:** name, phone, area, society and flat, home language, and your first child's name and date of birth. If the team sent you an invite code, enter it instead to see your existing family and bookings.
3. **Book a babysitter:**
   - Choose the child (or children), the day, the start time and 3, 6 or 9 hours. The price is shown before you send the request; it includes same-day, newborn and sibling charges where they apply.
   - Add notes for the caregiver, such as nap time or allergies.
   - Bookings run between 7 AM and 10 PM, start at least 45 minutes from now and can be up to 30 days ahead.
4. **Follow the visit:**
   - As soon as a caregiver is assigned, you see who is coming: name, rating, languages, and ID, police and training badges.
   - You also get your **4-digit visit code**. Share it only when the caregiver is at your door. They can't check in without it, so you know it's the right person.
   - The steps update live: on the way, arrived, visit complete.
5. **Afterwards:** read the visit summary (fed, nap, activities, a note), then rate the visit with stars and an optional comment.
6. **Messages:** ask the team anything; replies appear in the thread. You can also **Cancel** a booking (with a reason) until the visit starts.

Every screen has its own address, so reloading the page or pressing the phone's **Back** button keeps you where you were.

## Caregivers: caregiver app (`/caregiver/`)

Switch between **EN**, **ಕನ್ನಡ** and **हिंदी** at the top at any time; the choice is remembered.

1. **Link your profile:** create an account, then enter the invite code from your coordinator.
2. **Today:**
   - Your next visit: time, child and age, address, home language, the family's notes and a **leave by** time.
   - The **Available for urgent jobs** switch tells the team you can take same-day visits.
3. **Start travel** when you leave.
4. **I have arrived:** ask the parent for the 4-digit code in their app and type it in. After 5 wrong tries the visit locks; call your coordinator.
5. **During the visit**, tap what you did: fed, nap, diaper, play, story. These are saved on the phone as you go.
6. **Finish visit:** add a short note for the parent. It becomes the parent's visit summary.
7. **Running late** (10–45 minutes) and **Can't make it** (with a reason) alert the team at once, so they can tell the parent or send a backup.
8. **Schedule** shows the next 7 days. **Earnings** shows this week's estimate and paid weeks. **More** has messages to the team, training refreshers, your profile and verification status, and a **Call coordinator** button.

New visits and changes from the team appear on their own; there's no need to refresh.
