# KSL Kutumba Samithi — Design System (`DESIGN.md`)

> Warm, welcoming community hub for Kumaraswamy Layout friends — tactile paper-and-terracotta warmth paired with deep peacock teal accents, crisp tabular rupee typography, full Kannada script clarity, and seamless Light & Dark system theme parity.

---

## 1. Visual Identity & Mood
- **Personality**: Bengaluru neighbourliness, Sunday filter kaapi, terracotta courtyards, marigold warmth.
- **Hierarchy**: Calm, generous cream/espresso surfaces hold crisp high-contrast typography and soft tinted cards; **Terracotta Saffron** marks primary calls to action and active navigation; **Peacock Teal** marks positive settlements, verified admin actions, and incoming credits.
- **Accessibility**: Every interactive text/background combination meets **WCAG AA (`>= 4.5:1` normal text, `>= 3:1` large text >= 18.67px bold or >= 24px)**. Semantic status pills & balance badges always pair an **icon + label + color** (never color alone).

---

## 2. Color Tokens (Light & System `prefers-color-scheme: dark`)

Implemented via CSS custom properties in [`src/index.css`](../src/index.css) and mapped in [`tailwind.config.js`](../tailwind.config.js).

| Token | Role | Light Mode | Dark Mode | Contrast Notes |
| --- | --- | --- | --- | --- |
| `--ksl-bg` | Page canvas | `#FDF8F2` | `#14100D` | Warm ivory cream / warm deep espresso |
| `--ksl-surface` | Primary cards & nav rails | `#FFFFFF` | `#1E1814` | Elevated crisp card container |
| `--ksl-surface-subtle` | Wells, headers, alt rows | `#F5EDE3` | `#28201B` | Tactile warm paper tint |
| `--ksl-surface-hover` | Hover surface fill | `#EFE3D5` | `#322821` | Gentle interactive feedback |
| `--ksl-text` | Primary copy & headings | `#211913` | `#F6EFE7` | `> 14:1` against canvas & surface |
| `--ksl-text-muted` | Captions, hints, meta | `#5E4C3E` | `#C7B6A6` | `>= 6.2:1` Light / `>= 8.5:1` Dark |
| `--ksl-text-subtle` | Labels, placeholders | `#6E5A4B` | `#AC9A8A` | `>= 4.9:1` AA safe for captions/labels |
| `--ksl-border` | Card & input borders | `#E3D4C3` | `#3E3229` | Soft organic hairline dividers |
| `--ksl-border-strong` | Interactive outlines | `#C5B09A` | `#57473B` | Clear input boundary definition |
| `--ksl-saffron` | Primary button & active fill | `#C24914` | `#B84312` | `#FFFFFF` text -> `5.1:1` Light / `5.5:1` Dark |
| `--ksl-saffron-hover` | Primary hover fill | `#A83D0F` | `#9F370D` | Higher contrast on hover |
| `--ksl-saffron-text` | Inline accent links/labels | `#B5410E` | `#F59D73` | `>= 5.4:1` on surface |
| `--ksl-saffron-soft` | Active nav / pill background | `#FCEBE0` | `#392014` | Paired with `--ksl-saffron-text` (`>= 5.0:1`) |
| `--ksl-teal` | Secondary / "Gets back" pill fill | `#185E4C` | `#1C6B57` | `#FFFFFF` text -> `>= 6.0:1` |
| `--ksl-teal-text` | Positive semantic text | `#185E4C` | `#6AD0B4` | `>= 7.5:1` Light / `>= 8.2:1` Dark |
| `--ksl-teal-soft` | Positive surface tint | `#E1F3EC` | `#132E27` | Paired with `--ksl-teal-text` |
| `--ksl-warn-text` | Warning / owes badge ink | `#8C4606` | `#F6BA6F` | `>= 6.1:1` Light / `>= 8.4:1` Dark |
| `--ksl-warn-soft` | Warning pill / notice tint | `#FDF0DC` | `#362512` | Paired with `--ksl-warn-text` |
| `--ksl-danger` | Destructive button fill | `#B91C1C` | `#DC2626` | `#FFFFFF` text -> `>= 4.8:1` |
| `--ksl-danger-text` | Error text & alerts | `#B41A1A` | `#FCA5A5` | `>= 5.8:1` |
| `--ksl-danger-soft` | Error banner background | `#FEECEC` | `#361717` | Paired with `--ksl-danger-text` |
| `--ksl-info-text` | Info / neutral status ink | `#1E4794` | `#93B8FA` | `>= 6.8:1` |
| `--ksl-info-soft` | Info banner background | `#E8F0FE` | `#17253F` | Paired with `--ksl-info-text` |

> **QR Code Exception**: `QrCodeBox` always renders its QR canvas card on a `#FFFFFF` surface with `#1A1410` caption ink even in Dark mode so mobile UPI camera scanners never struggle with inverted contrast.

---

## 3. Typography (`@fontsource`, 100% Self-Hosted, Zero External Network Calls)

- **Latin UI & Display**: `@fontsource/plus-jakarta-sans` (`latin` subset weights `400`, `500`, `600`, `700`, `800`) — clean humanist geometric sans with friendly letterforms.
- **Kannada Script**: `@fontsource/noto-sans-kannada` (`kannada` subset weights `400`, `600`, `700`) appended directly in `--ksl-font-sans` so mixed Kannada + English member names (`ವಿಲಾಸ್ · Vilas`, tagline `ನಮ್ಮ ಕುಮಾರಸ್ವಾಮಿ ಲೇಔಟ್ ಬಳಗ`) align smoothly.
- **Tabular Figures**: Applied via `.ksl-num` (`font-variant-numeric: tabular-nums;`) on all `₹` amounts, balances, split percentages, OTP boxes, and message timestamps.

| Role | Size / Line-Height | Weight | Usage |
| --- | --- | --- | --- |
| Display Hero | `clamp(1.75rem, 5vw, 2.75rem)` / `1.12` | `800` | Landing page hero title |
| Page Title (`h1`) | `clamp(1.4rem, 3.5vw, 1.95rem)` / `1.2` | `800` | Every inner page heading |
| Section Heading (`h2`) | `1.125rem` (`18px`) / `1.3` | `700–800` | Card titles, tab headers, sheets |
| Body | `0.9375rem–1rem` (`15–16px`) / `1.55` | `400–500` | Paragraphs, post captions, messages |
| Input Control | `1rem` (`16px` minimum) / `1.4` | `500` | Prevents iOS Safari auto-zoom |
| Micro / Meta | `0.75rem` (`12px`) / `1.35` | `600` | Timestamps, role pills, helper copy |

---

## 4. Radii, Spacing, Elevation & Motion

- **Spacing Rhythm**: 4px base unit (`gap-2` `8px` minimum between tap targets, `p-4` `16px` mobile card padding scaling to `p-6` `24px` desktop, `space-y-6` section rhythm).
- **Radii**:
  - Inputs, buttons, nav items: `12px` (`rounded-xl`)
  - Interactive list tiles, chat bubbles: `16px` (`rounded-2xl`)
  - Primary cards, desktop dialogs: `24px` (`rounded-3xl`)
  - Pill badges, counters, avatars: `9999px` (`rounded-full`)
- **Shadows (Warm Espresso Tint)**:
  - `--ksl-shadow-sm`: `0 1px 2px rgba(33, 25, 19, 0.06), 0 1px 3px rgba(33, 25, 19, 0.04)`
  - `--ksl-shadow-md`: `0 8px 24px -6px rgba(33, 25, 19, 0.10), 0 2px 6px rgba(33, 25, 19, 0.05)`
  - `--ksl-shadow-sheet`: `0 20px 50px -12px rgba(20, 16, 13, 0.28)`
- **Motion**: Crisp `150ms–200ms cubic-bezier(0.22, 1, 0.36, 1)` hover/press & heart pop (`scale(1.06)` -> `1`), disabled cleanly inside `@media (prefers-reduced-motion: reduce)`.

---

## 5. Responsive Breakpoints & Navigation Contract

- **Widths Tested**: `320px`, `360px`, `390px`, `768px`, `1024px`, `1440px` (`0px` horizontal overflow across all viewports).
- **Viewport Height**: Always `100dvh` (`min-h-dvh`, `max-h-dvh`), never `100vh`.
- **Touch Targets**: `>= 44×44px` minimum for every button, tab, menu item, close button, and input (`>= 8px` gap).
- **Mobile Bottom Navigation (`< md`)**: 5 spacious tabs (`Home`, `Posts`, `Chat` with unread badge, `Expenses`, `More`). Tapping `More` opens a rounded warm bottom sheet containing `Members`, `Profile`, `Admin` (admins only), `System Health`, and current account badge. Hidden gracefully on 1:1/group active chat threads and while software keyboard inputs are focused (`max-height: 480px` & `:has(:focus)`).
- **Desktop Navigation (`md+`)**: Persistent `264px` sticky warm sidebar with active saffron left pill, unread counter, secondary footer utility links, and clean main column (`max-w-5xl`).
