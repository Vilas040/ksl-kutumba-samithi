# KSL Kutumba Samithi — Master Handover Document

> [!CAUTION]
> ### CRITICAL REMINDERS FOR KOUSTUBA (READ BEFORE TOUCHING ANY CODE)
> 1. **Do NOT change the website too much**: Be extremely careful while editing. The design, flows, and component hierarchies are already agreed upon, finely tuned, and thoroughly tested across 302 unit tests. Do not redesign existing pages, replace custom UI with generic templates, or refactor working patterns without explicit instruction.
> 2. **Do NOT touch the phone screen layout**: The mobile screens (360px–430px viewports, bottom tab navigation bar, drawer sheets, modal cards, and touch gestures) are completely dialed in. Leave the phone layouts untouched and stable.
> 3. **Work on PC when it comes to responsiveness and displaying**: When testing or adjusting responsiveness, layout behavior, and styling, do it on PC using desktop browser DevTools across the standard responsive breakpoints (`320px`, `360px`, `390px`, `768px`, `1024px`, and `1440px`), paying close attention to fine-pointer hover rules (`@media (hover: hover) and (pointer: fine)`).
> 4. **ZERO COST — Hard Rule**: Only free tier services. Never add any paid API, paid service, or anything requiring a credit card.
> 5. **Money Math**: Integer paise (`bigint`) manipulated strictly via `src/lib/money.js`. NEVER floating-point math in JS or SQL.
> 6. **No In-Chat SQL/Code Dumps**: Follow the workspace rule in `GEMINI.md`: never dump full SQL queries or large files in the chatbox; link directly to workspace files and conclude responses with step-by-step guides and test checklists.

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
  - **Zero Cost**: Only free tier plans.
  - **Money Math**: Integer `paise` (`bigint`) everywhere via `src/lib/money.js`.
  - **Timezone**: All calendar boundaries, timestamps, daily expenses, and birthdays are strictly in `Asia/Kolkata` (`IST`).
  - **Privacy**: Visitors see landing page, photo posts, and public member profiles (display name, avatar, bio). Visitors NEVER see phone, UPI ID, chat, expenses, or member tools. Admins have NO backdoor access to private 1:1 chats, circle chats they aren't members of, or private settlements.

---

## 2. Working With This Project (Workflow Protocol)

1. **"Read CLAUDE.md first"**: Always respect the rules in `CLAUDE.md`, `GEMINI.md`, and this `HANDOVER.md`.
2. **Concise, Direct Answers**: The user dislikes fluff and conversational padding. Provide targeted, actionable diffs and line fixes.
3. **"Don't rewrite the whole query / code again to show me"**: If diagnosing an error, target the root cause directly and provide only the corrected snippet or line.
4. **SQL Execution Flow**: SQL migrations are applied in the Supabase Dashboard SQL Editor. All test scripts are wrapped in `begin; ... rollback;` transactions so they can be run safely without altering real data.
5. **Git Operations**: Never run `git commit` or `git push` unless the user explicitly asks for it.
6. **Reuse Existing Helpers**: Never duplicate helper functions. Reuse `src/lib/money.js`, `src/lib/settleHelpers.js`, `src/lib/reactionHelpers.js`, `src/lib/swipeToReplyHelpers.js`, etc.
7. **Verification**: Always run `npm test` (all 302 tests passing) and `npm run build` before considering work done.

---

## 3. Codebase State & Latest Milestones (Safepoint: "before handing to koustuba")

### A. Migration 027: Swipe to Reply & Quoted Replies
- **Database**: `supabase/migrations/027_swipe_to_reply.sql` adds optional `reply_to_message_id` on `public.messages`, trigger validation (`prepare_and_rate_limit_message`), RPC `send_chat_message` with reply support, and `get_chat_messages` with quoted message preview resolution.
- **Frontend**:
  - `src/components/SwipeToReplyRow.jsx`: Touch gesture swipe-to-reply (48px axis lock, resistance up to 72px, haptic tick, edge-swipe rejection, tap protection).
  - `src/components/ReplyBar.jsx`: Quoted reply composer bar with dismiss and jump preview.
  - `src/components/ChatMessageBubble.jsx`: Quoted reply preview block with smooth jump-to-original and auto-pagination.

### B. Migration 028: Message Reactions & Desktop Reply Button Rail
- **Database**: `supabase/migrations/028_message_reactions.sql`:
  - `public.message_reactions`: one reaction per user per message (replaces on new emoji, removes on same emoji, cascades on message delete, member-only RLS, `replica identity full` for realtime).
  - `public.user_quick_reactions`: per-user private 4 quick reaction emojis (defaults `['😂', '😭', '❤️', '😮']`).
  - RPCs: `toggle_message_reaction` (with single emoji grapheme validation and 60/min rate limits), `get_message_reactions_detail`, `get_my_quick_reactions`, `set_my_quick_reactions`, `reset_my_quick_reactions`.
  - `get_chat_messages`: updated to return aggregated reaction summaries directly (zero N+1).
- **Frontend**:
  - `src/components/FloatingReactionBar.jsx`: 450ms long-press triggered floating pill with quick emojis + `+` button, entrance animations, and bubble action menu (Copy text, Reply, Delete).
  - `src/components/EmojiPickerSheet.jsx`: Code-split bottom sheet (75–85 dvh) with search, category jump bar, recent emojis, and quick emoji slot customizer with swap logic.
  - `src/components/ReactionChips.jsx`: Overlapping reaction chip under bubble with top 3 emojis + count and personal reaction highlight.
  - `src/components/ReactionDetailsSheet.jsx`: Bottom sheet with `All` and per-emoji tabs, reactor avatars/names, and "Tap to remove" for current user.
  - `src/components/MediaActionStack.jsx`: Responsive corner action stack for images, videos, and stickers ($\ge 168$px full, $112$–$167$px compact, $<112$px collapsed).
  - `src/components/ChatMessageBubble.jsx`: Desktop fine-pointer hover rail (`@media (hover: hover) and (pointer: fine)`) with Reply $\rightarrow$ React $\rightarrow$ Delete buttons on the inner side of the bubble. Long-press disabled on media to prevent lightbox conflicts.

---

## 4. Key Files Directory

| File Path | Description |
| --- | --- |
| `CLAUDE.md` | Primary project brief and hard rules. Read first! |
| `HANDOVER.md` | This document. Guidelines, warnings for Koustuba, and active architecture state. |
| `GEMINI.md` | Workspace rules: No in-chat file dumps, step-by-step guides, test checklists. |
| `src/index.css` | Filter coffee design tokens (`--bg`, `--surface`, `--border`, `--ksl-accent`, etc.) and fine-pointer utility classes. |
| `src/pages/ChatPage.jsx` | 1:1 and group chat page with real-time sync, optimistic updates, and sheet hosts. |
| `src/components/ChatMessageBubble.jsx` | Chat message bubbles with quoted replies, reaction chips, desktop hover rails, and media stacks. |
| `src/components/SwipeToReplyRow.jsx` | Pointer-event swipe-to-reply gesture row container. |
| `src/components/FloatingReactionBar.jsx` | Long-press floating reaction pill and action menu. |
| `src/components/EmojiPickerSheet.jsx` | Code-split full emoji picker & quick reactions customizer. |
| `src/components/ReactionDetailsSheet.jsx` | Bottom sheet showing reactor list and per-emoji tabs. |
| `src/components/MediaActionStack.jsx` | Corner action button stack for photos, videos, and stickers. |
| `src/lib/reactionHelpers.js` | Pure emoji validation, reaction summary aggregation, and slot swapping. |
| `src/lib/swipeToReplyHelpers.js` | Pure swipe gesture calculations and metrics. |
| `src/lib/money.js` | Pure integer paise math (`bigint`). |
| `supabase/migrations/027_swipe_to_reply.sql` | Migration 027 (Swipe-to-reply). |
| `supabase/migrations/028_message_reactions.sql` | Migration 028 (Reactions & quick reactions). |
| `supabase/tests/027_swipe_to_reply_test.sql` | Automated verification test for Migration 027. |
| `supabase/tests/028_message_reactions_test.sql` | Automated verification test for Migration 028. |

---

## 5. Verification Commands

Run these to verify codebase health at any point:

```bash
# 1. Run all vitest unit and component tests (38 test files, 302 tests passing)
npm test

# 2. Check production build cleanly succeeds (Vite build < 1s)
npm run build

# 3. Check git working directory
git status
```
