# Setup guide

This takes about 15 minutes. You need:
- a free [Supabase](https://supabase.com) account (the database, sign-in and live updates);
- a place to host static files. These steps use **GitHub Pages**, which is free.

The live copy at https://utsav16.github.io/Careops/ was set up exactly this way.

## 1. Create the Supabase project

1. Sign in at [supabase.com](https://supabase.com) and click **New project**.
2. Pick a name, a strong database password and the region closest to your users (for India: Mumbai).
3. Wait a minute or two while the project starts.

## 2. Create the database

The database is set up by two SQL files. Run them **in this order**:

1. [`supabase/migrations/20261202000000_careops.sql`](../supabase/migrations/20261202000000_careops.sql) creates the tables, security rules and every server function.
2. [`supabase/migrations/20261203000000_live_updates.sql`](../supabase/migrations/20261203000000_live_updates.sql) adds live updates (Supabase Realtime).

For each file:

1. Open the file on GitHub and click **Raw**. Select everything (**Ctrl+A**) and copy it (**Ctrl+C**).
2. In Supabase, open **SQL Editor**, then **+ New query**, then paste (**Ctrl+V**).
3. Click **Run**. You should see **"Success. No rows returned."**

**What you'll see along the way:**
- **"Potential issues detected" pop-up.** It warns about "destructive operations" and "tables without RLS". Both are expected. The script removes Supabase's default open permissions and switches row-level security on itself. Click **Run without RLS**; "Run and enable RLS" is also fine.
- **`syntax error at or near "supabase"`.** The file's *name* was pasted instead of its *contents*. Clear the editor and paste the contents.

**Optional: service areas.** Run [`supabase/seed.sql`](../supabase/seed.sql) the same way to add 14 Bengaluru areas. HSR Layout, Harlur, Sarjapur Road, Bommanahalli and Bellandur start live. You can add, remove or switch areas live later in **Ops → Settings → Service areas**.

To check the security rules are on, run:

```sql
select tablename, rowsecurity from pg_tables where schemaname = 'public' order by 1;
```

Every table should show `true`.

## 3. Sign-in settings

Open **Authentication → Sign In / Providers → Email**:

| Setting | For testing | For launch |
|---|---|---|
| **Enable Email provider** | On | On |
| **Confirm email** | **Off**, so new accounts can sign in at once | On, with your own email service (below) |

Supabase's built-in email is for trying things out only. It sends a few emails per hour, and only to your Supabase team's own addresses. Before launch, connect an email service under **Authentication → Emails → SMTP Settings**. Resend and Brevo, for example, both have free plans.

Then open **Authentication → URL Configuration**:

- **Site URL:** your site, e.g. `https://<user>.github.io/<repo>/`
- **Redirect URLs:** add `https://<user>.github.io/<repo>/**`

This lets password-reset and confirmation links open your apps.

**One email = one account.** An email address can only be used to create one account. That account works in all three apps. If someone signs up again with the same email, the apps say so and point them to **Sign in** or **Forgot password?**.

## 4. Connect the apps to your project

Click **Connect** at the top of the Supabase dashboard, or open **Project Settings → API Keys**. Copy:

- the **Project URL**, e.g. `https://abcdefghijklmnop.supabase.co` (without `/rest/v1/`);
- the **publishable key**, which starts with `sb_publishable_`. The older "anon" key also works.

Put them in [`shared/config.js`](../shared/config.js):

```js
window.CAREOPS_CONFIG = {
  supabaseUrl: 'https://abcdefghijklmnop.supabase.co',
  supabaseAnonKey: 'sb_publishable_…',
};
```

The publishable key is meant to be public: the database rules decide what each person can see.

**Never** put the **secret** key (`sb_secret_…`) or the **service_role** key in these files. The apps refuse to start with one. If one ever leaks, rotate it in Supabase.

## 5. Publish with GitHub Pages

1. On GitHub, open the repo, then **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**, then branch **main** and folder **/ (root)**. Click **Save**.
3. After 1–3 minutes your site is live at `https://<user>.github.io/<repo>/`.

| Page | Address |
|---|---|
| Home | `…/` |
| Ops console | `…/ops/` |
| Parent app | `…/parent/` |
| Caregiver app | `…/caregiver/` |

Every push to `main` republishes the site automatically.

## 6. Make yourself the admin

1. Open `…/ops/` and click **Create an account**. You'll see **"Team access needed"**; that is expected for the first account.
2. In Supabase **SQL Editor**, run (with your email):

   ```sql
   select private.make_admin('you@example.com');
   ```

   You should see **"Done: you@example.com is now an admin."**
3. Click **I ran it — reload**. The ops console opens with a **"Get CareOps running"** checklist.

`make_admin` lives in a private part of the database that the apps can't call, so only someone with access to your Supabase dashboard can run it. You only need it once.

## 7. Invite people

| Who | How |
|---|---|
| **Teammates** | **Settings → Team → Create invite code.** Choose Ops or Admin, then send the message. They create an account in `…/ops/` and enter the code. |
| **Caregivers** | **Caregivers → Add caregiver**, open their profile, then **Caregiver app → Create invite code**. They open `…/caregiver/`, create an account and enter the code. |
| **Parents** | Share `…/parent/`; they sign up and book. For families who already book on WhatsApp: **Families → Add family**, open the family, then **Parent app → Create invite code**. Their history then shows in their app. |

Invite codes work once and expire after 7 days. One account can be linked to one family and one caregiver profile.

## Updating an existing project

When a new file appears in `supabase/migrations/`, run it in the SQL Editor once. Files are safe to run in date order, and the newer ones are safe to run twice.

For example, projects set up before live updates existed need `20261203000000_live_updates.sql`. Until it's run, the apps still work, refreshing every few seconds instead of instantly.

## Troubleshooting

| Symptom | Fix |
|---|---|
| "Connect your backend" screen | `shared/config.js` is empty or the site hasn't redeployed yet. Wait 2 minutes and reload. |
| "Can't reach the server" | Check the Project URL (no `/rest/v1/`), and that the Supabase project isn't paused. Free projects pause after a week without use; click **Restore** in Supabase. |
| New accounts can't sign in | **Confirm email** is on and the confirmation email didn't arrive. Turn it off for testing, or set up SMTP. |
| Sign-up fails with "Email signups are disabled" | **Authentication → Sign In / Providers → Email** → turn **Enable Email provider** on. |
| "Team access needed" | Run `make_admin` (step 6), or ask an admin for a team invite code. |
| The ops pill says **Synced** instead of **Live** | Live updates aren't connected: run the live-updates migration. The console still refreshes every 8 seconds. |
| Password-reset link opens the wrong page | Set the Site URL and Redirect URLs (step 3). |

## Running it locally

The apps are static files, so you can open `ops/index.html` straight from disk. Paste your Project URL and key into the **Connect your backend** screen; they're saved in that browser only.

To run the tests, see [how-it-works.md](how-it-works.md#tests).
