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

## Tech Stack

- React + Vite (JavaScript)
- Tailwind CSS
- React Router
- `@supabase/supabase-js`
- PWA manifest (`public/manifest.webmanifest`)

