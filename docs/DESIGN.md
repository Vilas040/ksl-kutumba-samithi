# KSL Kutumba Samithi — Design System (`DESIGN.md`)

> Professional, official, calm and minimalist — a well-run residents' association, not a social app. Lots of whitespace, **one** accent colour (deep forest green), no gradients, no glows, no neon. Phone-first at 393px.

---

## 1. Single source of truth

Every colour, shadow and font in the app resolves to a CSS custom property declared in
[`src/index.css`](../src/index.css). There are **no hard-coded colours in any component**
(the only literals left are `src/hooks/useTheme.jsx`, which writes the `<meta name="theme-color">`
value and must be a plain hex, and `index.html`'s static fallbacks — both mirror `--ksl-bg`).

Themes resolve in three states, as before:
`:root` (light) → `:root[data-theme="dark"]` (explicit) → `@media (prefers-color-scheme: dark) :root:not([data-theme="light"])` (OS default).
The toggle lives in `ThemeProvider` ([`src/hooks/useTheme.jsx`](../src/hooks/useTheme.jsx)) with
`localStorage` persistence, surfaced by `<ThemeToggleButton />` pinned top-right on phone and desktop.

---

## 2. Colour tokens

| Token | Role | Light | Dark |
| --- | --- | --- | --- |
| `--ksl-bg` | Page canvas | `#FAFAF8` | `#0F1412` |
| `--ksl-surface` | Cards, nav, sheets | `#FFFFFF` | `#161C1A` |
| `--ksl-surface-muted` | Wells, alt rows, chips | `#F3F4F2` | `#1C2321` |
| `--ksl-surface-hover` | Hover fill | `#ECEDEA` | `#232B29` |
| `--ksl-border` | Hairline borders (1px) | `#E5E7EB` | `#27302D` |
| `--ksl-border-strong` | Input / outline buttons | `#D7DAD8` | `#36403D` |
| `--ksl-text-primary` | Headings & body | `#111827` | `#F2F4F3` |
| `--ksl-text-secondary` | Secondary copy, captions | `#4B5563` | `#A7B0AD` |
| `--ksl-text-muted` | Placeholders, eyebrow labels | `#9CA3AF` | `#6B7673` |
| `--ksl-accent` | The one accent — buttons, links, active nav | `#1F4E46` | `#5FA595` |
| `--ksl-accent-hover` | Accent hover fill | `#17403A` | `#74B6A7` |
| `--ksl-accent-soft` | Accent tint (pills, icon chips) | `#E8F0EE` | `#1A2B27` |
| `--ksl-on-accent` | Ink on an accent fill | `#FFFFFF` | `#0F1412` |
| `--ksl-danger` / `--ksl-on-danger` | Destructive fill / its ink | `#B42318` / `#FFFFFF` | `#E06C62` / `#0F1412` |
| `--ksl-danger-text` / `-soft` / `-border` | Error ink / banner / outline | `#B42318` / `#FEF3F2` / `#F3C6C2` | `#E8928A` / `#2A1A19` / `#4A2B28` |
| `--ksl-success` / `-soft` | Positive status | `#067647` / `#ECFDF3` | `#5BBD8C` / `#14241D` |
| `--ksl-warn-text` / `-soft` | Warning status | `#B54708` / `#FEF6EE` | `#D9A05B` / `#272018` |
| `--ksl-info-text` / `-soft` | Neutral status (grey, **not** a second accent) | `#4B5563` / `#F3F4F2` | `#A7B0AD` / `#1C2321` |

**Fixed-context tokens** (identical in both themes, by design):
`--ksl-on-media` (`#FFFFFF`) and `--ksl-media-scrim` / `--ksl-media-scrim-soft` / `--ksl-lightbox` for
text and scrims over photos and video; `--ksl-video-bg` (`#000000`) behind `<video>`;
`--ksl-qr-surface` / `--ksl-qr-ink` so QR codes stay dark-on-white for phone scanners in dark mode;
`--ksl-whatsapp` / `--ksl-whatsapp-hover` / `--ksl-on-whatsapp` for the WhatsApp brand button;
`--ksl-avatar-1…5` flat tints for avatar fallbacks.

> **Contrast note**: `--ksl-text-muted` (`#9CA3AF` on white = **2.6:1**, dark = **3.7:1**) is below WCAG AA
> for body text. It is used only for input placeholders and tiny eyebrow labels. Every text/background
> pair that carries meaning uses `--ksl-text-secondary` (≥ 7:1 light, ≥ 6:1 dark) or
> `--ksl-text-primary`. `--ksl-accent` on surface is 9.3:1 light and 6.6:1 dark; `--ksl-on-accent` on
> `--ksl-accent` is 9.3:1 light and 6.6:1 dark.

---

## 3. Typography

- **Latin**: `Inter` (`@fontsource/inter`, weights 400/500/600/700, `latin` subset, self-hosted — zero external requests).
- **Kannada**: `Noto Sans Kannada` (weights 400/500/600), applied automatically to any `:lang(kn)` element and available as `font-kannada`.
- **Letter-spacing**: `0` everywhere — on `html`, `body`, headings and inputs. The Tailwind `tracking-tight`/`tighter` utilities are remapped to `-0.01em`, the maximum allowed, for large headings only. The single exception is `.ksl-eyebrow` (`0.04em`, uppercase, 12px).
- **Numerals**: `.ksl-num` (`tabular-nums`) on every ₹ amount, balance, split percentage, OTP box, counter and timestamp.

| Role | Size | Line height | Weight |
| --- | --- | --- | --- |
| Page title (`h1`) | `clamp(1.45rem, 4vw, 1.875rem)` → 23–30px | 1.25–1.3 | 600 |
| Section heading (`h2`) | 20px (`text-xl` / `text-lg`) | 1.4 | 600 |
| Card heading (`h3`) | 16px | 1.4 | 600 |
| Body | 15–16px (`body` default 15px) | **1.6** | 400–500 |
| Secondary / caption | 14px | 1.6 | 400–500 |
| Small label, meta | 12px | 1.35 | 500 |
| Input control | 16px minimum (prevents iOS zoom) | 1.4 | 400–500 |

Headings are **600**, never 800/900 — `font-extrabold` and `font-black` no longer appear anywhere in `src/`.

---

## 4. Shape, depth and spacing

- **Radius**: cards `12px` (`rounded-2xl` / `rounded-3xl` / `rounded-card`), buttons & inputs `10px` (`rounded-lg` / `rounded-xl` / `rounded-control`), pills & avatars `999px` (`rounded-full`). The Tailwind scale is remapped in [`tailwind.config.js`](../tailwind.config.js), so existing utilities resolve to the new shape system.
- **Borders**: always `1px solid var(--ksl-border)`. No stacked or thick borders; the only accent edge is the 2px left rule on the members-only notice.
- **Shadows**: `--ksl-shadow-sm` and `--ksl-shadow-md` are both `0 1px 2px rgba(0,0,0,0.04)` in light and **`none` in dark**; `--ksl-shadow-sheet` is `0 4px 16px rgba(0,0,0,0.06)` in light, `none` in dark. Depth in dark mode comes from surface steps and borders, not shadow.
- **Spacing**: 4px grid. 16px page gutters (`px-4`), 20px card padding (`p-5`, the `Card` default), 24px between sections (`space-y-6`), minimum 8px between tap targets.

---

## 5. Responsive contract (unchanged, still enforced)

- Mobile-first, designed at **393px**, verified from **320px** up with 0px horizontal overflow.
- `100dvh` only (`min-h-dvh` / `max-h-dvh`), never `100vh`.
- Every button, tab, menu item and input is at least **44×44px** with at least 8px between targets.
- Inputs are at least 16px to prevent iOS Safari auto-zoom.
- Bottom tab bar plus a More sheet on phones; persistent sidebar from `md` up.
- Tables become stacked cards; modals become full-screen sheets on phones.
- Safe areas respected via `viewport-fit=cover` and `env(safe-area-inset-*)`; the keyboard never covers the chat or form input.
