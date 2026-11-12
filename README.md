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

## Tech Stack

- React + Vite (JavaScript)
- Tailwind CSS
- React Router
- `@supabase/supabase-js`
- PWA manifest (`public/manifest.webmanifest`)

