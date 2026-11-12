# KSL Kutumba Samithi

A private, zero-cost community web app for our friend group in **Kumaraswamy Layout, Bengaluru** — hangout plans, photo posts, chat, profiles, and expense splitting.

---

## 1. Prerequisites (one-time setup on your computer)

1. Install **Node.js** (LTS version) from [nodejs.org](https://nodejs.org/).
2. Install **Git** from [git-scm.com](https://git-scm.com/).
3. Verify both work by opening a terminal (PowerShell or Command Prompt) and running:
   ```bash
   node -v
   npm -v
   git --version
   ```

---

## 2. Create a free Supabase project (no credit/debit card)

1. Go to [supabase.com](https://supabase.com/) and click **Start your project**.
2. Sign in using your **GitHub** account (free, no credit or debit card required).
3. Click **New project** (if asked to create an Organization first, give it any name like `KSL`, choose the **Free** plan, and click **Create organization**).
4. Fill in the project form:
   - **Name**: `ksl-kutumba-samithi`
   - **Database Password**: pick a strong password and save it somewhere safe (you do not need it for Milestone 1, but keep it for later).
   - **Region**: pick **South Asia (Mumbai)** (`ap-south-1`) so it is fast in Bengaluru.
   - **Pricing Plan**: confirm **Free — $0/month** is selected.
5. Click **Create new project** and wait 1–2 minutes until the dashboard says your project is ready.

---

## 3. Find your Supabase Project URL and Anon Key

1. Open your project in the Supabase Dashboard.
2. In the left sidebar, click **Project Settings** (the gear icon near the bottom).
3. Click **Data API** (or **API** under Configuration):
   - Copy **Project URL** (looks like `https://abcdefghijklm.supabase.co`).
4. Next, click **API Keys** (or scroll to Project API keys on the API page):
   - Under **Legacy anon, service_role API keys** or **Publishable / anon key**, copy the **`anon` `public`** key (or the `sb_publishable_...` / `eyJ...` public key).
   - **Important**: Never copy or paste the `service_role` / secret key into `.env` or browser code. Only use the public `anon` key.

---

## 4. Run the app locally

1. Open a terminal inside the project folder (`c:\KSL`).
2. Install packages:
   ```bash
   npm install
   ```
3. Create your local `.env` file by copying `.env.example`:
   - On Windows PowerShell:
     ```powershell
     Copy-Item .env.example .env
     ```
   - Or manually create a file named `.env` in the root folder (`c:\KSL\.env`).
4. Open `.env` and paste your values from Step 3:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-public-anon-key-here
   ```
5. Start the development server:
   ```bash
   npm run dev
   ```
6. Open the **Local** URL shown in the terminal (usually `http://localhost:5173`) in your browser.
7. Visit `http://localhost:5173/health` (or click **System Health** in the app) — it should show a green **OK** badge.

---

## 5. Open on your phone over your local Wi-Fi network

1. Make sure your **computer and phone are connected to the same Wi-Fi network**.
2. Start the dev server with `npm run dev` (it is already configured with `--host` to listen on your local network).
3. Look in the terminal output for the **Network** URL, for example:
   ```text
   ➜  Local:   http://localhost:5173/
   ➜  Network: http://192.168.1.42:5173/
   ```
4. Type that exact **Network** URL (including `:5173`) into Chrome or Safari on your phone.
5. **If it does not load on Windows**:
   - Windows Defender Firewall may ask for permission the first time Node.js runs on a network — choose **Allow access** for **Private networks**.
   - Or confirm your Wi-Fi network profile in Windows Settings is set to **Private** (not Public), or temporarily allow port `5173` in Windows Firewall.

---

## 6. Deploy to Vercel for free (no card required)

1. Push this repository to a **GitHub** repo (free account, public or private).
2. Go to [vercel.com](https://vercel.com/) and click **Sign Up** -> **Continue with GitHub** (Hobby / Free plan — no credit card required).
3. On the Vercel dashboard, click **Add New...** -> **Project**.
4. Find your `ksl-kutumba-samithi` GitHub repository and click **Import**.
5. Keep the detected settings:
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
6. Expand **Environment Variables** and add these two variables (matching your `.env`):
   - Name: `VITE_SUPABASE_URL` -> Value: your Supabase Project URL
   - Name: `VITE_SUPABASE_ANON_KEY` -> Value: your Supabase public `anon` key
7. Click **Deploy** and wait ~1 minute.
8. Once deployed, open your `.vercel.app` URL and visit `/health` to confirm it shows **OK**.

---

## 7. Part A Setup: Database SQL, Brevo SMTP & Email OTP (Milestone 2)

> **Security rule**: **Never** put the Supabase `service_role` (or secret) key in `.env`, Vercel frontend env vars, or browser code. Only `VITE_SUPABASE_ANON_KEY` is allowed in the frontend.

### 7.1 Run the database migration SQL

1. Open your project in the **Supabase Dashboard**.
2. In the left sidebar, click **SQL Editor** -> **New query**.
3. Open `supabase/migrations/001_profiles_roles.sql` from this project, copy the entire file, and paste it into the SQL Editor.
4. Click **Run** (or press `Ctrl+Enter`). You should see **Success. No rows returned**.
5. To verify, open **Table Editor** in the left sidebar and confirm the `profiles` table exists with RLS enabled.

### 7.2 Set up Brevo free SMTP (300 emails/day, no card)

Supabase's built-in mailer is heavily rate-limited for testing. Use Brevo's free SMTP plan instead:

1. Create a free account at [brevo.com](https://www.brevo.com/) (Free plan — no credit/debit card required).
2. In Brevo, verify a sender email address (for example, your personal Gmail/Outlook under **Senders, Domains & Dedicated IPs** -> **Senders** -> **Add a sender**).
3. Go to **SMTP & API** (click your profile name at the top right -> **SMTP & API**) -> **SMTP** tab -> **Generate a new SMTP key** and copy it.
4. Note your Brevo SMTP details:
   - **Host**: `smtp-relay.brevo.com`
   - **Port**: `587`
   - **Username**: your Brevo login email
   - **Password**: the SMTP key you just generated
5. In the **Supabase Dashboard**, go to **Project Settings** -> **Authentication** -> **SMTP Settings** (or **Notifications -> Custom SMTP**):
   - Turn ON **Enable Custom SMTP**.
   - Enter the Brevo host, port (`587`), username, SMTP key password, your verified **Sender email**, and **Sender name** (`KSL Kutumba Samithi`).
   - Click **Save**.

### 7.3 Update the two Email Templates (OTP code, no magic links)

1. In Supabase Dashboard, go to **Authentication** -> **Emails** (or **Email Templates**).
2. Open the **Magic Link** template:
   - Change the **Subject** to something friendly, e.g. `Your KSL Kutumba Samithi login code`.
   - Replace the body so it shows the numeric code `{{ .Token }}` instead of `{{ .ConfirmationURL }}`, for example:
     ```html
     <h2>Namaskara!</h2>
     <p>Enter this 6-digit code to log in to KSL Kutumba Samithi:</p>
     <p style="font-size: 28px; font-weight: bold; letter-spacing: 4px;">{{ .Token }}</p>
     <p>If you did not request this, you can safely ignore this email.</p>
     ```
   - Click **Save**.
3. Open the **Confirm Signup** template (first-time users receive this template when `signInWithOtp` creates their account):
   - Change the **Subject** to `Your KSL Kutumba Samithi verification code`.
   - Replace `{{ .ConfirmationURL }}` with `{{ .Token }}` using the same code snippet above.
   - Click **Save**.

### 7.4 Configure URLs & OTP length

1. In Supabase Dashboard -> **Authentication** -> **URL Configuration**:
   - Set **Site URL** to `http://localhost:5173` while developing locally (update this to your `https://your-app.vercel.app` URL once deployed).
   - Under **Redirect URLs**, add:
     - `http://localhost:5173/**`
     - `https://your-app.vercel.app/**` (when deployed)
   - Click **Save**.
2. In Supabase Dashboard -> **Authentication** -> **Providers** -> **Email**:
   - Confirm **Enable Email provider** is ON.
   - Confirm **Email OTP** is enabled and check the **Email OTP Length** setting (recommended: **6** digits).
   - Note: The frontend expects `EXPECTED_OTP_LENGTH = 6` in `src/lib/authHelpers.js`. If your Supabase project sends an 8-digit code and cannot be changed, update `EXPECTED_OTP_LENGTH` in `src/lib/authHelpers.js` from `6` to `8`.

### 7.5 Promote your own account to Admin (legacy Milestone 2 step)

If you have not run Milestone 2b yet, you can promote your account with SQL; otherwise, `vilasgv800@gmail.com` is seeded automatically in Milestone 2b below:

1. Start the app (`npm run dev`), go to `/login`, and log in once with your own email address.
2. Enter your display name on the **"What should we call you?"** screen.
3. Open **Supabase Dashboard** -> **SQL Editor** -> **New query** and run:
   ```sql
   update public.profiles
   set role = 'admin'
   where lower(email) = lower('your-email@example.com');
   ```
4. Refresh the web app — your Profile and Home greeting will now show **Admin**, and **Chat** and **Expenses** will appear in navigation.

---

## 8. Milestone 2b Setup: Allowed-Emails List & Admin Page

### 8.1 Run the allowed-emails SQL migration

1. Open your project in **Supabase Dashboard** -> **SQL Editor** -> **New query**.
2. Open `supabase/migrations/002_allowed_emails.sql`, copy the entire file, and paste it into the SQL Editor.
3. Click **Run**.
   - This creates `allowed_emails` (seeded with `vilasgv800@gmail.com` as `admin`) and `app_settings` (`open_visitor_login = false`).
   - It adds `is_blocked` to `profiles`, creates `hook_check_allowed_email`, and marks any earlier test accounts not on `allowed_emails` as blocked.

### 8.2 Enable the "Before User Created" Auth Hook (Required)

1. In the **Supabase Dashboard**, go to **Authentication** -> **Hooks** (under Configuration).
2. Click **Add hook** and choose **Before User Created**.
3. Set **Hook type** to **Postgres Function**.
4. Select Schema **`public`** and Function **`hook_check_allowed_email`**.
5. Click **Create hook** (or **Save**).

### 8.3 Manage who can log in at `/admin`

1. Log in at `/login` with your admin email (`vilasgv800@gmail.com`).
2. Click **Admin** in the sidebar (desktop) or top bar (mobile) to open `/admin`.
3. Use **Add emails** to add your friends' emails (comma, space, or newline separated) and pick their role (`Member`, `Visitor`, or `Admin`).
4. Keep **Let anyone log in as a visitor** turned **OFF** for invite-only access.
5. Use **Block / Unblock** to cut off or restore access for someone who has already logged in, or **Remove** if they have never logged in yet.

---

## 9. Milestone 3 Setup: Profiles, Avatars & WhatsApp Call

### 9.1 Run the profiles SQL migration

1. Open your **Supabase Dashboard** -> **SQL Editor** -> **New query**.
2. Open `supabase/migrations/003_profiles.sql`, copy the entire file, and paste it into the SQL Editor.
3. Click **Run**.
   - This adds `bio` (max 300 chars) to `profiles`, creates `profile_contacts` with strict owner/member-only RLS, creates `get_member_contact(target)`, and configures the `avatars` Storage bucket (public read, 200 KB max, images only).

### 9.2 Verify the `avatars` Storage bucket

1. In the Supabase Dashboard, click **Storage** in the left sidebar.
2. Confirm a bucket named **`avatars`** exists and has the **Public** badge.
3. Log in on the site:
   - Open `/profile` to upload a compressed photo, set a bio, and (for Members/Admins) add an optional phone number (`+91...`) and UPI ID with show/hide switches.
   - Open `/members` (Members/Admins only) to browse member cards and tap a card to open `/members/:id` and test the **Call on WhatsApp** button (`https://wa.me/...`).

---

## 10. Milestone 4 Setup: Admin Extras (Visitor Log, Email Alert, Admin Code)

### 10.1 Run the admin extras SQL migration

1. Open your **Supabase Dashboard** -> **SQL Editor** -> **New query**.
2. Open `supabase/migrations/004_admin_extras.sql`, copy the entire file, and paste it into the SQL Editor.
3. Click **Run**.
   - This creates `visitor_log`, `admin_secrets`, `admin_unlocks`, all admin code functions (`set_admin_code`, `verify_admin_code`, `is_admin_unlocked`, `lock_admin_session`), the `log_my_login` and `purge_old_visitor_log` RPCs, and updates RLS policies on `allowed_emails` and `app_settings` to require an unlocked admin session.

### 10.2 Set your admin code (first time)

1. Log in to the app with your admin email.
2. Open `/admin` — you will see a **"Set your admin code"** screen.
3. Enter a code (at least 8 characters) and confirm it. This code protects the admin panel.
4. After setting it, you will be taken to the admin panel. The session stays unlocked for 8 hours.

### 10.3 Deploy the "notify-admin" Edge Function (email alerts)

> **Note**: This step requires the Supabase CLI. If you do not want email alerts yet, you can skip this — the rest of Milestone 4 works without it.

1. Log in to Supabase CLI from the `c:\KSL` folder:
   ```bash
   npx supabase login
   ```
2. Initialize local Supabase config if prompted (keep `supabase/migrations` untouched):
   ```bash
   npx supabase init
   ```
3. Link to your project (find your **Project ID / ref** under **Project Settings -> General**, e.g. `abcdefghijklm`):
   ```bash
   npx supabase link --project-ref YOUR_PROJECT_REF
   ```
4. Set the Edge Function secrets (replace the placeholders):
   ```bash
   npx supabase secrets set WEBHOOK_SECRET="a-random-secret-string-you-make-up" BREVO_API_KEY="your-brevo-api-key" ADMIN_EMAIL="vilasgv800@gmail.com" SENDER_EMAIL="your-verified-brevo-sender@email.com"
   ```
   - **WEBHOOK_SECRET**: Make up a random string (e.g. `ksl-webhook-secret-change-me`). You will use the same string when creating the Database Webhook.
   - **BREVO_API_KEY**: In Brevo, go to **SMTP & API** -> **API Keys** -> **Generate a new API key** (`xkeysib-...` — this is different from the SMTP key you used earlier).
   - **ADMIN_EMAIL**: Your admin email where you want to receive alerts.
   - **SENDER_EMAIL**: The same verified sender email you set up in Brevo for SMTP.
5. Deploy the Edge Function:
   ```bash
   npx supabase functions deploy notify-admin --no-verify-jwt
   ```
   - `--no-verify-jwt` is required because the function is called by a Database Webhook (using `x-webhook-secret`), not a browser JWT.

### 10.4 Create a Database Webhook on visitor_log

1. In the Supabase Dashboard, go to **Integrations** (left sidebar) -> **Database Webhooks** (click **Enable webhooks** if shown).
2. Click **Create a new hook**.
3. Configure:
   - **Name**: `notify_admin_on_visitor_login`
   - **Table**: `visitor_log`
   - **Events**: Check **Insert** only.
   - **Type**: **Supabase Edge Functions**
   - **Edge Function**: Select `notify-admin`.
   - **HTTP Headers**: Add a header:
     - Name: `x-webhook-secret`
     - Value: The same `WEBHOOK_SECRET` string you set in step 4.
4. Click **Create webhook**.

### 10.5 Get a Brevo API Key (if you only have an SMTP key)

The Edge Function uses Brevo's **HTTP API**, not SMTP. If you only generated an SMTP key:

1. In Brevo, go to **SMTP & API** -> **API Keys** tab (not the SMTP tab).
2. Click **Generate a new API key** and copy it.
3. Set it as the `BREVO_API_KEY` secret (step 10.3 above).

---

## 11. Milestone 5 Setup: Photo Posts, Likes, Comments & Share

### 11.1 Run the posts SQL migration

1. Open your **Supabase Dashboard** -> **SQL Editor** -> **New query**.
2. Open `supabase/migrations/005_posts.sql`, copy the entire file, and paste it into the SQL Editor.
3. Click **Run**.
   - This creates `posts`, `post_images`, `post_likes`, and `post_comments` with RLS enabled on every table.
   - It adds triggers to cap each post at **4 images** and each user at **5 posts per day** (IST), protecting your 1 GB free Storage limit.
   - It creates the `get_posts_feed` (keyset pagination, 10 per page) and `get_post_by_id` RPCs.
   - It creates the private **`post-images`** Storage bucket (`500 KB` file limit, images only) with RLS policies so only logged-in, non-blocked users can view signed URLs and only members/admins can upload into their own `<user_id>/` folder.

### 11.2 Verify the `post-images` Storage bucket

1. In the **Supabase Dashboard**, click **Storage** in the left sidebar.
2. Confirm a bucket named **`post-images`** appears alongside `avatars`.
3. Confirm **`post-images`** is **Private** (unlike `avatars`, it should **not** have a **Public** badge). Images are loaded using short-lived (1-hour) signed URLs.

### 11.3 Test creating, liking, commenting, and sharing posts

1. Log in as a **Member** or **Admin** and click **Posts** in the bottom bar (phone) or sidebar (desktop).
2. Tap **New post**, pick 1 to 4 photos, optionally add a caption, and tap **Publish post**.
3. Tap the heart icon to like/unlike, open a post to add a comment, and tap **Share** to copy/share the `/posts/:id` link.
4. *(Optional)* Open a shared `/posts/:id` link in a private/incognito window while logged out — it should ask you to log in at `/login` and automatically send you back to that post afterward.

### 11.4 Post Read Repair Migration (`006_posts_access_fix.sql`)

If any approved member or visitor sees an error loading posts created by someone else, run `supabase/migrations/006_posts_access_fix.sql` in **Supabase Dashboard -> SQL Editor -> New query**. It safely backfills any missing profile rows (without upgrading unlisted emails) and refreshes the Milestone 5 `SELECT` policies and `EXECUTE` grants.

### 11.5 Milestone 5 Access Verification Matrix

Confirm all 6 rows below pass:

| Account | Load `/posts` | See images | Like & comment | Delete post |
| --- | --- | --- | --- | --- |
| **Post author (Member)** | Yes | Yes | Yes | Own post only |
| **Admin** | Yes | Yes | Yes | Own post only (not others') |
| **3rd Member** | Yes | Yes | Yes | Own post only |
| **Visitor** | Yes | Yes | Yes | No (`New post` hidden) |
| **Blocked user** | No (signed out → Access removed) | Nothing | Nothing | Nothing |
| **Logged-out / anon** | No (sent to `/login`) | Nothing | Nothing | Nothing |

---

## 12. Milestone 6 Setup: Expenses (Trips, Equal Split & Who Owes Whom)

### 12.1 Run the expenses SQL migrations

1. Open your **Supabase Dashboard** -> **SQL Editor** -> **New query**.
2. If setting up fresh, run `supabase/migrations/007_events_expenses.sql`.
3. If you already ran the earlier `007_events_expenses.sql`, run `supabase/migrations/008_fix_expense_triggers.sql` (fixes error `42703` by splitting the deferred totals `CONSTRAINT TRIGGER` functions per table cleanly without touching existing tables or policies).
   - Creates/maintains `events`, `event_participants`, `expenses`, `expense_payers`, and `expense_splits` with strict RLS on every table.
   - Money is stored strictly as integer `paise` (`bigint`, up to `100,000,000` paise = ₹10,00,000 per bill), with `DEFERRABLE INITIALLY DEFERRED` constraint triggers verifying payer sums and split sums match `amount_paise` at commit time.
   - Direct `INSERT`/`UPDATE`/`DELETE` on `expenses`, `expense_payers`, and `expense_splits` are blocked — all expense writes run inside single-transaction `SECURITY DEFINER` RPCs (`create_expense`, `update_expense`, `delete_expense`).
   - Only active (`member` or `admin`, not blocked) **participants** of a trip/event can read its bills or balances (`admin` has no override on trips they don't belong to).

### 12.2 Verify automated money unit tests & production build

1. In the `c:\KSL` terminal, run the Vitest suite for `src/lib/money.js` (zero-float rupee parsing, `en-IN` formatting, deterministic equal splits, and `BigInt` "who owes whom" breakdown):
   ```bash
   npm run test
   ```
2. Build the production bundle:
   ```bash
   npm run build
   ```

### 12.3 Milestone 6 Role Verification Matrix

Confirm all 4 roles behave as expected:

| Account | See `/expenses` | Read trip `/expenses/:id` | Add / edit / delete bills | Rename / Close / People |
| --- | --- | --- | --- | --- |
| **Trip creator (Member)** | Yes (trips joined) | Yes | Add & edit/delete own (while Open) | Yes (cannot remove anyone in a bill) |
| **Another participant (Member)** | Yes (trips joined) | Yes | Add & edit/delete own only (not others') | No (read-only header & roster) |
| **Non-participant Member / Admin** | Lists only their own trips | No ("Event not found or not part of this event") | No | No |
| **Visitor** | No ("Members only" screen) | No ("Members only" screen) | No | No |

---

## 13. Milestone 7 Setup: Advanced Splits, Settle-Up, UPI/QR, Activity Log & Disputes

### 13.1 Run the Milestone 7 SQL migration

1. Make sure Milestone 6 migrations (`007_events_expenses.sql` and `008_fix_expense_triggers.sql`) have already been run in **Supabase Dashboard -> SQL Editor**.
2. Open **Supabase Dashboard** -> **SQL Editor** -> **New query**.
3. Open `supabase/migrations/009_advanced_splits_settle_disputes.sql`, copy the entire file, and paste it into the SQL Editor.
4. Click **Run**.
   - Adds `split_type` (`equal`, `custom`, `percentage`, `by_item`) and `split_input` to `expenses`, plus `expense_items`, `settlements`, `expense_disputes`, and append-only `event_activity` with strict participant-only RLS on every table.
   - Replaces `create_expense` / `update_expense` so **all split math runs server-side in integer `bigint` paise** (largest-remainder method for percentages with ties broken ascending by `user_id`, and equal per-item splits summed for itemized bills).
   - Adds settlement RPCs (`mark_settlement_paid`, `confirm_settlement`, `reject_settlement`, `cancel_settlement`) so **only `confirmed` settlements** update `get_event_balances` and `get_my_events`.
   - Adds dispute RPCs (`raise_dispute`, `resolve_dispute`) and blocks closing a trip while any open dispute or pending settlement exists.

### 13.2 Verify Vitest unit tests & production build

1. Run the full integer money & UPI link test suite (`21` tests in `src/lib/money.test.js` and `src/lib/upi.test.js`):
   ```bash
   npm run test
   ```
2. Build the production bundle:
   ```bash
   npm run build
   ```

### 13.3 Milestone 7 Role Verification Matrix

Confirm these permissions across participants, non-participants, and visitors:

| Action | Trip creator | Expense creator | Receiver (Creditor) | Other participant | Non-participant / Visitor |
| --- | --- | --- | --- | --- | --- |
| **Add / use all 4 splits (`Equal`, `Exact`, `%`, `By item`)** | Yes | Yes | Yes | Yes | No |
| **Edit / Delete an expense** | Own expenses only | Own expenses only | No (unless creator of expense) | No | No |
| **Mark payment (`I've paid`) & Cancel while pending** | Yes (as payer) | Yes (as payer) | Yes (as payer) | Yes (as payer) | No |
| **Confirm received / Not received (Reject)** | Receiver only | Receiver only | Yes | Receiver only | No |
| **Raise a concern / dispute** | Yes | Yes | Yes | Yes | No |
| **Resolve open dispute** | Yes | Expense disputes they created | No | No | No |
| **Close trip (blocked if open dispute or pending payment)** | Yes (once clear) | No | No | No | No |
| **Read Activity log (newest first, append-only)** | Yes | Yes | Yes | Yes | No |

---

## 14. Milestone 8 Setup: Group & 1:1 Chat, Stickers, Media & 30-Day Cleanup

### 14.1 Run the Milestone 8 SQL migration

1. Open **Supabase Dashboard** -> **SQL Editor** -> **New query**.
2. Open `supabase/migrations/010_chat.sql`, copy the entire file, and paste it into the SQL Editor.
3. Click **Run**.
   - Creates `conversations`, `conversation_members`, `sticker_packs`, `stickers`, and `messages` with strict RLS on every table (**admin has zero special access** to private 1:1 chats).
   - Seeds the `"KSL Kutumba Samithi"` group chat, auto-enrolls all active members/admins (plus adds a trigger on `profiles`), and seeds the 2 built-in sticker packs (`KSL Classics` and `Bengaluru Moods`).
   - Enables Supabase Realtime on `public.messages` (respecting RLS).
   - Creates private Storage buckets `chat-media` (8 MB limit) and `stickers` (100 KB limit) with conversation-member/owner RLS.

### 14.2 Deploy the `purge-chat-media` Edge Function (30-Day Media Cleanup)

1. Generate a long random purge secret (for example in PowerShell):
   ```powershell
   [Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }))
   ```
2. Set the secret in Supabase (built-in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are already provided automatically to Edge Functions):
   ```bash
   npx supabase secrets set CHAT_PURGE_SECRET="<YOUR_CHAT_PURGE_SECRET>"
   ```
3. Deploy the cleanup Edge Function (with JWT check off so `pg_cron` can call it using the shared `x-purge-secret` header):
   ```bash
   npx supabase functions deploy purge-chat-media --no-verify-jwt
   ```
4. Test cleanup safely using your secret (`?days=0` purges all current un-expired test chat media right away; without `?days=0` it only deletes media older than 30 days):
   ```bash
   curl -X POST "https://<YOUR_PROJECT_REF>.supabase.co/functions/v1/purge-chat-media?days=0" ^
     -H "x-purge-secret: <YOUR_CHAT_PURGE_SECRET>" ^
     -H "Content-Type: application/json"
   ```

### 14.3 Schedule daily 30-day cleanup with `pg_cron` + `pg_net`

1. In **Supabase Dashboard** -> **Database** -> **Extensions**, enable **`pg_cron`** and **`pg_net`**.
2. Open **SQL Editor** -> **New query**, replace `<YOUR_PROJECT_REF>` and `<YOUR_CHAT_PURGE_SECRET>`, and click **Run**:
   ```sql
   select cron.schedule(
     'ksl-purge-expired-chat-media',
     '15 21 * * *', -- 02:45 AM IST daily (21:15 UTC)
     $$
     select net.http_post(
       url := 'https://<YOUR_PROJECT_REF>.supabase.co/functions/v1/purge-chat-media',
       headers := jsonb_build_object(
         'Content-Type', 'application/json',
         'x-purge-secret', '<YOUR_CHAT_PURGE_SECRET>'
       ),
       body := '{}'::jsonb
     );
     $$
   );
   ```

### 14.4 Milestone 8 Role & Security Checklist

| Account / Role | Group Chat (`/chat`) | Private 1:1 (A & B) | Stickers & Media | Unlisted / Other Private 1:1 |
| --- | --- | --- | --- | --- |
| **Member A / Member B (in 1:1)** | Read, send text/stickers/media, delete own | Read & send messages, Call on WhatsApp (if phone shared) | Max 30 custom stickers, photos <= 1280px, video <= 8 MB & 30s | Zero access to others' 1:1 chats |
| **Member C (not in A+B chat)** | Read & send in group | Cannot read or insert into A+B chat | Can upload own stickers (<= 30) | Zero rows returned |
| **Admin (not in A+B chat)** | Read & send in group | **NO special access** to A+B private 1:1 chat | Standard member limits | Zero rows returned (`is_conversation_member` only) |
| **Visitor / Blocked / Logged-out** | No (`Members only` / blocked screen) | No | No | Zero rows / storage objects |

---

## 15. Milestone 10 Setup: Friend Circles ("I'm a friend of...") & Circle Chats

### 15.1 Run the Friend Circles SQL migration

1. Make sure Milestone 8 (`010_chat.sql`) and Milestone 9 (`011_visitor_members_browsing.sql`) have already been run in **Supabase Dashboard -> SQL Editor**.
2. Open **Supabase Dashboard** -> **SQL Editor** -> **New query**.
3. Open `supabase/migrations/012_friend_circles.sql`, copy the entire file, and paste it into the SQL Editor.
4. Click **Run**.
   - Creates `circles` (seeded with **Vilas** using the active admin email and **Krithik** with `owner_email = null`) and `circle_members` with strict RLS on every table.
   - Adds `circle_id` to `conversations`, creates one group chat per circle (`"Vilas's circle"` and `"Krithik's circle"`), keeps `"KSL Kutumba Samithi"` as the global everyone chat, and ensures circle chats are **not** enrolled by the `"everyone"` trigger.
   - Automatically keeps `conversation_members` synced with `circle_members` and ensures circle owners are always enrolled in **both** circles (`source = 'owner'`) immediately or upon first login.

### 15.2 Set the second circle's owner email (when ready)

1. Make sure Krithik's email is added to **Allowed Emails** as a **Member** (in `/admin` -> **Emails**).
2. In `/admin`, open **Circles** (on narrow phones tap **More -> Circles**).
3. Enter Krithik's email under **Krithik** (`Krithik's circle`) and tap **Save owner**.
   - If Krithik has already logged in, they are added to both circles and both circle chats right away; otherwise, a database trigger enrolls them automatically the moment they first log in.

### 15.3 Milestone 10 Role & Privacy Checklist

| Account / Role | Redirected to `/friend-of`? | Profile Circle Line | Group Chats Visible (`/chat`) | Switch / Admin Access |
| --- | --- | --- | --- | --- |
| **New / Unassigned Member** | Yes (cannot leave `/friend-of` until chosen) | Appears after choosing | Only `"KSL Kutumba Samithi"` until picking a circle | One-time choice (`choose_circle`) |
| **Vilas Circle Member** | No | `"Friend of Vilas"` | `"KSL Kutumba Samithi"` + `"Vilas's circle"` (NOT Krithik's) | Cannot switch themselves |
| **Krithik Circle Member** | No | `"Friend of Krithik"` | `"KSL Kutumba Samithi"` + `"Krithik's circle"` (NOT Vilas's) | Cannot switch themselves |
| **Circle Owner / Admin** | No | `"Friend of Vilas & Krithik"` | Everyone chat + BOTH circle chats (`"Vilas's circle"`, `"Krithik's circle"`) | Unlocked Admin can manage circles; cannot remove owner from own circle |
| **Visitor / Blocked / Logged-out** | No | None | Zero chat access | Zero rows on `circles` / `circle_members` |

---

## 16. Milestone 11 Setup: Daily Expense (`/daily`, IST Timeline & Mini-Events)

### 16.1 Run the Daily Expense SQL migration

1. Make sure Milestones 6–10 migrations (`007` through `012`) have already been run in **Supabase Dashboard -> SQL Editor**.
2. Open **Supabase Dashboard** -> **SQL Editor** -> **New query**.
3. Open `supabase/migrations/013_daily_expense.sql`, copy the entire file, and paste it into the SQL Editor.
4. Click **Run**.
   - Adds `events.kind` (`'occasion' | 'daily'`, defaulting existing rows to `'occasion'`) and filters `get_my_events()` to `kind = 'occasion'` so daily entries never appear under `/expenses`.
   - Adds `expenses.category`, `expenses.spent_at`, and optional `expenses.note`.
   - Adds `create_daily_expense(...)` and `update_daily_expense(...)`, creating/updating hidden `'daily'` mini-events (max 15 participants, `spent_at` at most 1 day in the future) in one transaction and delegating straight to existing `create_expense` / `update_expense` server logic.
   - Enforces max **50 daily entries per user per IST calendar day** via trigger and tags daily mini-event logs with `event_kind: 'daily'`.
   - Adds `get_daily_timeline(day)`, `get_daily_summary(day)`, and `get_daily_recent_people()` computing day boundaries strictly in `Asia/Kolkata` (`IST`).

### 16.2 Customizing quick templates (optional)

1. Open `src/lib/dailyTemplates.js`.
2. Add, reorder, or rename templates (`key`, `label`, `icon`) as needed — no database migration is required for new lowercase slug keys (e.g. `coffee`).

### 16.3 Milestone 11 Role & Privacy Checklist

| Account / Role | See entry on `/daily`? | Visible on `/expenses`? | Settle / UPI / Raise Concern | Edit / Delete Entry |
| --- | --- | --- | --- | --- |
| **Entry Creator (Member/Admin)** | Yes (for that IST day) | **No** (hidden from `/expenses`) | Yes (`SettleUpSheet` & `DisputeSheet`), plus resolve disputes | Yes (no Close/Reopen buttons) |
| **Involved Member (in `"With"`)** | Yes (exact share & payers shown) | **No** | Yes (`Settle / Pay`, confirm/reject, flag concern) | No (creator only) |
| **Non-involved Member** | **No** (excluded by participant RLS) | **No** | No access | No |
| **Admin (NOT in `"With"`)** | **No** (**NO admin override**) | **No** | No access | No |
| **Visitor / Blocked / Logged-out** | **No** (`Members only` / zero rows) | No | No | No |

---

## 17. Milestone 11b Setup: Settle Up Hub (`/settle`), Batch Payments & 7-Day History

### 17.1 Run the Settle Up & Batch Payments SQL migration

1. Make sure Milestone 11 (`013_daily_expense.sql`) has already been run in **Supabase Dashboard -> SQL Editor**.
2. Open **Supabase Dashboard** -> **SQL Editor** -> **New query**.
3. Open `supabase/migrations/014_settle_hub_batches.sql`, copy the entire file, and paste it into the SQL Editor.
4. Click **Run**.
   - Creates `settlement_batches` (`status`: `'pending' | 'confirmed' | 'rejected' | 'cancelled'`) with strict RLS (`from_user` / `to_user` members/admins only; zero direct writes) and a unique index blocking concurrent pending batches for the same pair.
   - Adds nullable `batch_id` to `settlements` and `expense_disputes` plus a trigger preventing out-of-sync status edits on batched settlements outside batch RPCs.
   - Adds server RPCs `mark_batch_paid(...)` (creates one normal settlement per mini-event via `mark_settlement_paid`, validating full running total and max 100 entries), `confirm_batch(...)`, `reject_batch(...)` (creates one single dispute for the batch), `cancel_batch(...)`, `get_my_daily_pair_entries()`, `get_my_pending_settlements()`, `get_my_waiting_settlement_count()`, and `get_my_payment_history()`.

### 17.2 Important note on the 7-day payment history window

- `get_my_payment_history()` shows payments created within the **last 7 days** (`created_at >= now() - interval '7 days'`).
- This 7-day window is a **display window only** — underlying `settlements` and `settlement_batches` records stay permanently in PostgreSQL for exact balances and per-event audit logs.

### 17.3 Milestone 11b Role & Privacy Checklist

| Account / Role | Access `/settle` & Menu Badge | See Daily Running Totals (A &harr; B) | Pay / Confirm / Reject | Payment History (`#history`) |
| --- | --- | --- | --- | --- |
| **Payer (A)** | Yes (badge when A is receiver) | Yes (netted A &harr; B only) | Can pay full running total once & cancel pending batch | Own last-7-day payments only |
| **Receiver (B)** | Yes (badge increments) | Yes (netted A &harr; B only) | Sees under **Waiting for you**: **Received** / **Not received** (opens 1 dispute) | Own last-7-day payments only |
| **Member C (not in A &harr; B entries)** | Yes (only C's own pairs) | **No** A &harr; B data | Only C's own payments | Zero A &harr; B rows |
| **Admin (not in A &harr; B entries)** | Yes (only Admin's own pairs) | **No** A &harr; B data (**NO admin override**) | Only Admin's own payments | Zero A &harr; B rows |
| **Visitor / Blocked / Logged-out** | **No** (hidden from Menu; `Members only` / blocked) | **No** | No | Zero rows |

---

## 18. Milestone 12 Setup: Saala (`/saala`, Peer Loan Requests & Chat Cards)

### 18.1 Run the Saala SQL migration

1. Make sure Milestone 11b (`014_settle_hub_batches.sql`) has already been run in **Supabase Dashboard -> SQL Editor**.
2. Open **Supabase Dashboard** -> **SQL Editor** -> **New query**.
3. Open `supabase/migrations/015_saala.sql`, copy the entire file, paste it into the SQL Editor, and click **Run**.
4. Open `supabase/migrations/016_saala_chat_routing.sql`, copy the entire file, paste it into the SQL Editor, and click **Run**.
   - Creates `saala_requests`, `saala_request_recipients`, `saala_contributions`, and `saala_repayments` with integer paise (`bigint`) checks, strict SELECT-only RLS (zero direct writes), and Realtime enabled.
   - Guarantees ONE `saala_requests` row per request (zero duplicate requests): `visibility = 'all'` fans out linked `'saala_card'` messages across group/circle chats + every active member's 1:1 DM (all sharing one live `confirmed_paise` progress bar), while `visibility = 'specific'` sends cards and receipts strictly into selected friend(s)' 1:1 DMs and hides the request everywhere (including `/saala`) for everyone else.
   - Extends `messages` for server-created `'saala_card'` and `'system'` rows (blocked from client direct inserts in RLS), and updates `get_my_conversations()` so previews & unread counts respect Saala privacy rules.
   - Adds `SECURITY DEFINER` RPCs: `create_request`, `cancel_request`, `close_request`, `mark_contribution_paid`, `confirm_contribution`, `reject_contribution`, `cancel_contribution`, `mark_repayment_paid`, `confirm_repayment`, `reject_repayment`, `cancel_repayment`, `get_saala_cards`, `get_saala_feed`, `get_saala_request_detail`, `get_saala_waiting_count`, and `get_my_saala_waiting`.

### 18.2 Privacy & Separation Guarantee

- Saala money is **never** mixed into `/expenses` event balances or `/settle` daily running totals.
- Everyone allowed to view a request sees the card, amount asked, and total confirmed raised (`progress bar`), updating live over Realtime.
- Individual lender names and amounts are visible **only** to the borrower and that specific lender (both in `/saala` and in group-chat server payment receipts via `can_view_saala_contribution` / `can_view_saala_repayment`).

### 18.3 Milestone 12 Role & Privacy Matrix

| Account / Role | Sees Chat Card & Total Raised | Sees Lender Names & Individual Amounts | Actions Allowed |
| --- | --- | --- | --- |
| **Borrower (Member/Admin)** | Yes (live progress) | Yes — sees all their lenders, pending items, per-lender outstanding | Ask, close early, cancel (if `₹0` confirmed), Received / Not received, Repay each lender |
| **Lender (Member/Admin)** | Yes (live progress) | **Only their own** contributions, repayments & outstanding balance | Lend (`>= ₹1` up to remaining), cancel pending, confirm/reject borrower repayments |
| **Unrelated Member** | Yes (only if `visibility = 'all'` or picked) | **No** (hidden in DB RLS & RPCs; zero server receipts in chat) | Lend while `open` |
| **Admin (not borrower/lender)** | Yes (only if `visibility = 'all'` or picked) | **No** (**NO admin override**) | Lend if eligible; zero override on private lenders or specific-friend requests |
| **Visitor / Blocked / Logged-out** | **No** (hidden from Menu; `Members only` / blocked) | **No** | Zero rows & zero chat access |

---

## 19. Milestone 13 Setup: Organise an Event (`/organise`, OSM Map, Attendance & Expenses Link)

### 19.1 Run the Organise an Event SQL migration

1. Make sure Milestone 12 (`015_saala.sql` and `016_saala_chat_routing.sql`) has already been run in **Supabase Dashboard -> SQL Editor**.
2. Open **Supabase Dashboard** -> **SQL Editor** -> **New query**.
3. Open `supabase/migrations/017_organise_events.sql`, copy the entire file, paste it into the SQL Editor, and click **Run**.
   - Extends `events` with `kind = 'planned'` plus nullable planning columns (`purpose`, `starts_at timestamptz`, `notes`, `location_name`, `location_lat`, `location_lng`, `invite_scope`, `cancelled_at`, `expense_event_id`) without touching `'occasion'` or `'daily'` rows.
   - Creates `event_invites` (`event_id`, `user_id`, `rsvp` `'going' | 'not_going' | null`, `responded_at`) with strict SELECT-only RLS (`can_view_planned_event`).
   - Adds `SECURITY DEFINER` RPCs: `get_server_time()`, `create_planned_event(...)`, `update_planned_event(...)` (enforces creator-only & strictly before `starts_at`), `cancel_planned_event(...)`, `respond_attendance(...)` (enforces server time between `starts_at - 30 min` and end of event IST day), `create_expense_tab_for_event(...)` (idempotent wrapper creating an `'occasion'` expense tab for `going` + creator, or all invited + creator if nobody answered), `get_my_planned_events()`, and `get_planned_event_detail(p_event_id)`.

### 19.2 Map Search & Links Policy (Zero Cost, No API Keys)

- Location picking uses free **OpenStreetMap** tiles (`© OpenStreetMap contributors`) via **Leaflet**.
- **Nominatim** searches fire **only when you press Search** (never on keystroke), throttled to at most 1 request per 1.1 seconds and cached in memory (`src/lib/nominatim.js`).
- **"Open in Google Maps"** uses a plain link (`https://www.google.com/maps/search/?api=1&query=lat,lng`) with zero Google Maps JavaScript SDK or API keys.

### 19.3 Milestone 13 Role & Privacy Matrix

| Account / Role | See Event & Map (`/organise/:id`) | Attendance Popups (`I'm there` / `Not there`) | Actions Allowed |
| --- | --- | --- | --- |
| **Event Creator (Member/Admin)** | Yes | Listed as Host in **There** | Edit before start, Cancel (`ConfirmDialog`), idempotent **Split expenses** -> **Open expenses** |
| **Invited Member** | Yes | Yes (from 30m before start to end of IST day, changeable until day ends) + 10m / zero / missed popups once | Answer / change RSVP in window, **Open expenses** if included |
| **Uninvited Member** | **No** (excluded by RLS & RPCs) | None | None |
| **Admin (not creator & not invited)** | **No** (**NO admin override**) | None | Zero access |
| **Visitor / Blocked / Logged-out** | **No** (hidden from Menu; `Members only` / blocked) | None | Zero rows |

---

## Tech Stack

- React + Vite (JavaScript)
- Tailwind CSS
- React Router
- `@supabase/supabase-js`
- PWA manifest (`public/manifest.webmanifest`)

