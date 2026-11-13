# KSL Kutumba Samithi — Master Handover Document

> **To the next AI agent**: Read this document and `CLAUDE.md` carefully before writing any code or answering any prompt. The user is continuing work from an account switch. Everything you need to know about the architecture, past decisions, user preferences, and active codebase state is documented here.

---

## 1. Quick Project Orientation

- **Project Name**: KSL Kutumba Samithi (Kumaraswamy Layout, Bengaluru).
- **Audience**: Private 10–20 person friend circle.
- **Tech Stack**:
  - **Frontend**: React 18 + Vite (JavaScript only, no TypeScript), Tailwind CSS, React Router v6, Lucide icons.
  - **Styling**: Phone-first responsive design, dark/light theme with "Filter coffee" color palette tokens defined in `src/index.css`.
  - **Backend**: Supabase (PostgreSQL, Row Level Security, Auth OTP, Storage, Realtime).
  - **Email**: Brevo SMTP for login OTP and admin alerts (strictly free tier).
  - **Hosting**: Vercel (free hobby tier).
- **Core Rules**:
  - **Zero Cost**: Only free tier plans. Never introduce any paid service or API requiring a credit card.
  - **Money Math**: Integer `paise` (`bigint`) everywhere via `src/lib/money.js`. NEVER floating-point math in JS or SQL.
  - **Timezone**: All calendar boundaries, timestamps, daily expenses, and birthdays are strictly in `Asia/Kolkata` (`IST`).
  - **Privacy**: Visitors see landing page, photo posts, and public member profiles (display name, avatar, bio). Visitors NEVER see phone, UPI ID, chat, expenses, or member tools. Admins have NO backdoor access to private 1:1 chats, circle chats they aren't member of, or private settlements.

---

## 2. Working With This User (Prompt Understanding & Workflow Protocol)

The user has specific preferences and a clear working style. Follow these guidelines strictly:

1. **"Read CLAUDE.md first"**:
   - The user starts almost every prompt with this phrase. Always respect the rules in `CLAUDE.md` and this `HANDOVER.md`.
2. **Concise, Direct Answers**:
   - The user dislikes fluff, unnecessary conversational padding, and repeated summaries of whole files.
   - When fixing an issue or answering, provide targeted, actionable code or diffs.
3. **"Don't rewrite the whole query / code again to show me"**:
   - If the user pastes an SQL error or code problem, diagnose the exact root cause directly and provide only the corrected snippet or line fix. Never re-paste a 500-line script if a 5-line fix is all that is needed.
4. **SQL Execution Flow**:
   - The user runs SQL migrations directly in the Supabase Dashboard SQL Editor.
   - When a migration or test fails, the user will paste the Postgres error. Diagnose line number, ambiguous variables, check constraints, or syntax errors immediately.
5. **Git Operations**:
   - **NEVER** run `git commit` or `git push` unless the user explicitly tells you to do so. Keep the working tree clean and inspect diffs with `git diff`.
6. **Reuse Existing Helpers**:
   - Never duplicate existing logic or helper functions. Reuse `src/lib/money.js`, `src/lib/settleHelpers.js`, `src/lib/homeHelpers.js`, `src/lib/authHelpers.js`, `src/hooks/useAuth.jsx`, etc.
7. **Verification**:
   - Always verify changes with `npm test` (all 132 tests should pass) and `npm run build` (Vite build should produce zero errors).

---

## 3. Current State of the Codebase (Milestone 14 Completed)

### Milestone 14: Logged-in Home Content & Home Features
The database migration and full frontend implementation for Milestone 14 are complete and active.

#### A. Database Migration: `supabase/migrations/018_home_features.sql`
- **Birthdays**:
  - Table: `user_birthdays` (`user_id`, `day`, `month`, `year` optional 1940..current year - 5).
  - RLS: users can only read their own row; direct client writes blocked (RPC only).
  - RPCs:
    - `set_my_birthday(day, month, optional year)`: active members & admins only; validates real calendar dates (29 Feb allowed); upserts user row.
    - `get_my_birthday()`: returns caller's day, month, and year.
    - `get_next_birthdays(limit default 3, max 10)`: active members & admins only; computed in `Asia/Kolkata`; orders by next occurrence date; leap day (29 Feb) handled as 28 Feb in non-leap years; today is 0 days left; never returns birth year; groups co-birthdays; excludes blocked users and visitors.
- **Admin Notes**:
  - Tables: `admin_notes` (`id`, `title`, `body` max 600 chars, `audience` `'members'|'everyone'`, `created_by`, `created_at`, `expires_at`, `retired_at`) and `admin_note_receipts` (`note_id`, `user_id`, `seen_at`, `read_at`).
  - Added to `supabase_realtime` publication for instant delivery.
  - RLS: Admins read all; active users read unretired, unexpired notes matching audience (`everyone` for visitors, both for members/admins); blocked/logged-out see nothing; receipts are self-read only.
  - RPCs:
    - `create_admin_note(title, body, audience, expires_in_hours)`: admin only, rate limit 10/hour.
    - `retire_admin_note(note_id)`: admin only.
    - `admin_list_notes()`: admin only, returns latest 50 with seen & read counts (never individual names).
    - `get_my_admin_notes()`: returns latest 20 notes visible to caller with caller's `seen_at` and `read_at`.
    - `mark_admin_note_seen(note_id)`: idempotent, records earliest seen timestamp.
    - `mark_admin_notes_read()`: marks all currently visible notes as read.
- **On This Day**:
  - RPC: `get_on_this_day_photos(limit default 12)`: returns photos from posts posted on today's calendar date (`Asia/Kolkata`) in earlier years, sorted newest year first.
- **Testing**: `supabase/tests/018_home_features_test.sql` passed all 12 tests in the Supabase SQL Editor.

---

### B. Frontend Implementation

#### 1. Home Page Structure (`src/pages/LandingPage.jsx`)
Replacing the old "Among our members" section, the logged-in home displays the following vertical stack below greeting and shortcut tiles:
1. `<NotificationCarousel />`:
   - Priority items:
     a) Payments waiting for my confirmation (Settle up and Saala waiting receipts, with "Received" and "Not received" actions).
     b) Nearest upcoming planned event with live countdown (`days, hours, minutes, seconds`).
     c) Unread messages count for chats.
     d) Open Saala requests.
     e) "You're all caught up" calm card when empty.
   - Auto-advances every 5 seconds with a progress bar, dots, left/right touch swipe, pause/play toggle, pausing on hover/focus/tab-hidden.
2. `<HomeBalanceCard />`:
   - Shows "You owe ₹X" with `Settle up ->` button linking to `/settle`.
   - Shows "You get ₹X" when someone owes money, with **NO** "Settle up" button (fixed per user request).
   - Shows "All settled" when balances are zero.
3. `<OnThisDayCard />`:
   - 1:1 aspect ratio square photo frame showing memories from earlier years on today's date.
   - Accessible to visitors as well (if post permissions permit).
4. `<NextBirthdayCard />`:
   - Shows upcoming birthdays with days left ("in X days" or "Today! 🎂").
   - Includes celebration confetti and wish banner when a birthday is today.

#### 2. Admin Notes System
- `src/context/AdminNotesContext.jsx` & `src/hooks/useAdminNotes.js`:
  - Centralized hook and provider handling Realtime channel subscription to `admin_notes` inserts.
  - Fallback poll every 60 seconds; refreshes on window focus and visibility change.
  - Tracks unread count and unseen popup queue.
- `src/components/AdminNotePopup.jsx`:
  - Dimmed backdrop, centered modal card (max-width 420px, 24px radius, `white-space: pre-wrap` for plain text).
  - Esc to close, focus trapped, background scroll locked.
  - Automatically marks note as seen.
  - On close: shrinks and flies directly into the Notes trigger button (`data-admin-notes-trigger="true"`) using Web Animations API.
- `src/components/AdminNotesSheet.jsx`:
  - Bottom sheet drawer listing notes newest first with unread indicator.
  - Opening the sheet automatically calls `mark_admin_notes_read()`.
- `src/pages/AdminPage.jsx`:
  - Admin writing space: title, body with live 600-character counter, audience picker, expiry picker, live preview, send button with toast.
  - Admin notes list: shows title/body, audience badge, timestamp, active/expired/retired status, seen/read counts, and Retire button with `ConfirmDialog`.

#### 3. Phone Navigation & Button Placement (`src/layouts/AppShell.jsx`)
- **Bottom Bar (Phones)**: 5 primary items:
  1. `Home` (`/`)
  2. `Posts` (`/posts`)
  3. `Chat` (`/chat`) — center
  4. `Notes` — Action button with `Mail` icon, unread red dot, and `data-admin-notes-trigger="true"` to open `AdminNotesSheet`.
  5. `Profile` (`/profile`)
- **Fixes Applied**:
  - The duplicate `Expenses` button was removed from the phone bottom bar (Expenses is already accessible via the 3-per-row ShortcutTiles on the Home page, desktop sidebar, and desktop top bar).
  - The envelope icon was removed from the mobile top header to avoid duplicate icons on phones.
  - The envelope icon (`AdminNotesHeaderButton`) was kept in desktop top bars.

---

## 4. Key Files Directory & Responsibilities

| File Path | Description / Responsibility |
| --- | --- |
| `CLAUDE.md` | Primary brief and project hard rules. Read before every task. |
| `HANDOVER.md` | This master handover document. |
| `src/index.css` | Design tokens (Filter coffee palette: `--bg`, `--surface`, `--surface-2`, `--border`, `--text`, `--muted`, `--primary`, `--link`, `--accent-green`, `--accent-red`). |
| `src/layouts/AppShell.jsx` | Main app shell with responsive navigation (phone bottom bar + desktop sidebar & top bar). Mounts `AdminNotePopup` and `AdminNotesSheet`. |
| `src/pages/LandingPage.jsx` | Home screen for logged-in and logged-out users. Renders Milestone 14 home content cards. |
| `src/pages/AdminPage.jsx` | Admin panel (members, visitor log, circles, admin code unlock, Admin Notes composing & listing). |
| `src/components/HomeBalanceCard.jsx` | Home balance summary card (netting daily expenses & trip balances). Only shows Settle Up button when owing. |
| `src/components/NotificationCarousel.jsx` | Home priority notification carousel (settlements, countdowns, unread chats, Saala). |
| `src/components/OnThisDayCard.jsx` | On This Day photo memory card. |
| `src/components/NextBirthdayCard.jsx` | Next upcoming birthdays card. |
| `src/components/BirthdayPicker.jsx` | Day/month/year selector for birthdays. |
| `src/components/BirthdayRequiredScreen.jsx` | Gate/modal to collect birthday from members. |
| `src/components/AdminNotePopup.jsx` | Centered popup for unseen admin notes with fly animation. |
| `src/components/AdminNotesSheet.jsx` | Bottom sheet showing full list of admin notes. |
| `src/context/AdminNotesContext.jsx` | Context for admin notes unread counts, sheet toggles, and popups. |
| `src/hooks/useAdminNotes.js` | Realtime listener, polling, and RPC calls for admin notes. |
| `src/lib/homeHelpers.js` | Pure helpers for computing home balance status and formatting. |
| `src/lib/money.js` | Pure integer paise math (`bigint`) for splits, netting, formatting. |
| `supabase/migrations/018_home_features.sql` | Migration SQL for Birthdays, Admin Notes, and On This Day. |
| `supabase/tests/018_home_features_test.sql` | Verification tests for migration 018. |

---

## 5. Verification Commands

Always run these commands before handing back work:

```bash
# 1. Run all unit and helper tests (132 tests across 11 test suites)
npm test

# 2. Check production build cleanly succeeds
npm run build

# 3. Check git status to ensure working directory is clean
git status
```

---

## 6. What's Next on the Roadmap

- **Milestone 15: Web Push Notifications** (Planned):
  - Service worker background notifications when browser is closed.
  - VAPID keys, push subscription storage table, Edge Function for sending web-push alerts.
- Follow user instructions for any further UI polish or new milestones.

