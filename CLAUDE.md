# KSL Kutumba Samithi: project brief (read this before every task)

## What this is
A private website for a friend group in Kumaraswamy Layout, Bengaluru: hangout expenses, photo posts, chat, profiles. About 10-20 people. Name: "KSL Kutumba Samithi" (a Kannada tagline can appear on the landing page). Fun, friendly tone.

## Hard rules
- ZERO COST. Only free plans. Never add a paid service, a paid API, or anything that asks for a credit/debit card. If something would, stop and ask me.
- Login is email OTP only: a 6-digit code typed into the site. No SMS or phone OTP.
- No voice chat. A "Call" button opens WhatsApp (wa.me link, phone stored with country code).
- Texting, stickers and media (1:1 and group) happen inside our own site.
- Work ONE milestone at a time. Do not build features from other milestones.
- After each milestone give me: files changed, how to run it, and a test checklist.
- I am still learning. Explain manual steps (Supabase dashboard, SQL, env vars, Vercel) as numbered steps.

## Roles
- Login gate: Only emails on `allowed_emails` (or open visitor login when turned on) can log in, managed at `/admin`.
- Visitor: logs in by email OTP. Sees the public landing page and photo posts. Can like, comment, share. Cannot see chat, expenses or phone numbers.
- Member: approved by admin. Everything a visitor can do, plus profile, posting photos, group and 1:1 chat with stickers and media, expense splitter with UPI pay links, WhatsApp call button.
- Admin: special admin code/ID login. Approves, removes and manages members, sees the visitor log, gets an email on every new visitor login. Does not manage posts and cannot read private chats.

## Features
- Profiles: name, browser-compressed photo (`avatars` bucket, max 256x256 / under 100 KB), bio (max 300 chars); optional E.164 phone and UPI ID stored in `profile_contacts` (members/admins only via `get_member_contact` RPC with hide toggles, never exposed to visitors or public pages), WhatsApp `wa.me` call button.
- Photo posts: `/posts`, `/posts/:id` (all logged-in non-blocked roles) and `/posts/new` (members & admin only). Max 4 images per post, compressed in browser (max 1280px long side, WebP/JPEG ~0.8 quality, target under 300 KB, EXIF-oriented) before upload to private `post-images` bucket (500 KB hard limit, `<user_id>/...` path), served with 1-hour batch `createSignedUrls`. Captions max 500 chars; comments 1-500 chars. Max 5 posts per IST calendar day per user (DB trigger). Likes & comments open to all logged-in non-blocked users (including visitors); sharing uses Web Share API or clipboard link (`/posts/:id` with `returnTo` login redirect when logged out). Only the post author can edit or delete their post (and storage files); comments can be deleted by the comment author or post author. Admin has NO special override over posts or comments. Do not show posts on the public landing page.
- Chat: group chat and 1:1 chat, our own sticker packs plus member-uploaded stickers, media with limits (images compressed, small video cap, chat media deleted after 30 days). Private chats readable only by the two people.
- Expense splitter: events, expenses, several payers, equal/custom/percentage/by-item splits, balances, simplified settle-up, UPI pay link (upi://pay) and a QR code on desktop, receiver confirms payment, activity log, disputes. Money stored as integer paise.
- Admin panel: member approval and removal, visitor log (25/page, search, purge >90 days), email alert on new visitor login (Brevo HTTP API via Edge Function, max 1/email/6h, max 50/day), admin code unlock (bcrypt-hashed, 5 wrong = 15 min lockout, 8-hour session, never in localStorage).

## Stack
React + Vite (JavaScript, keep it simple), Tailwind CSS, React Router, Supabase (Postgres, Auth, Storage, Realtime), Brevo free SMTP for OTP and admin emails, Vercel hosting on the free address. Installable from the browser as a PWA (Add to Home Screen). No native Android app.

## Free-tier limits to respect
About 1 GB file storage, 500 MB database, 300 emails/day, free Supabase projects pause after a week of inactivity (add a keep-alive ping later). Compress images, cap videos, expire chat media.

## Security
Row-level security on every table. Secrets never in browser code. Admin code stored hashed (pgcrypto bcrypt) and rate-limited (5 attempts = 15 min lockout). OTP requests rate-limited. Phone numbers and UPI IDs hidden from visitors. Admin panel gated by admin code unlock (is_admin_unlocked()) on allowed_emails, app_settings, and visitor_log. Edge Function secrets (BREVO_API_KEY, WEBHOOK_SECRET, ADMIN_EMAIL, SENDER_EMAIL) live only in Supabase, never in frontend.

## RESPONSIVENESS RULES (non-negotiable, every screen)
1. Mobile-first: design for 360px width first, then scale up with min-width breakpoints (640, 768, 1024).
2. No horizontal scroll at any width from 320px up. Media max-width:100%, flex children min-width:0, long text wraps.
3. No fixed pixel widths for layout. Use flex/grid, %, rem and clamp().
4. Use dvh units, never 100vh.
5. Touch targets at least 44x44px with at least 8px between them.
6. Input font-size at least 16px; correct input types (email, tel, numeric).
7. Navigation: bottom tab bar on phones, sidebar on desktop.
8. Tables become stacked cards on phones. Modals become full-screen sheets on phones.
9. Respect safe areas (viewport-fit=cover, env(safe-area-inset-*)). The keyboard must never hide the chat or form input.
10. Images are responsive, lazy-loaded, with aspect-ratio set.
11. Before calling a milestone done, check every screen at 320, 360, 390, 768, 1024 and 1440 widths and report any issues.

## Milestones
1 Setup and landing page. 2 Email OTP login and roles. 3 Profiles and WhatsApp call button. 4 Admin panel, visitor log, new-login email. 5 Photo posts, likes, comments, share. 6 Events and expenses (equal split, balances). 7 Advanced splits, settle-up, UPI links and QR, activity log, disputes. 8 Chat (group and 1:1, stickers, media). 9 Polish, keep-alive ping, PWA install, mobile check, deploy.

