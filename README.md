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
2. Click **Admin** in the sidebar (desktop) or bottom tab bar (mobile) to open `/admin`.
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

## Tech Stack

- React + Vite (JavaScript)
- Tailwind CSS
- React Router
- `@supabase/supabase-js`
- PWA manifest (`public/manifest.webmanifest`)

