# KSL Kutumba Samithi — Design System (`DESIGN.md`)

> Warm Bengaluru Filter Coffee aesthetic: cozy, rich tones, warm amber accent, fluid responsive typography, phone-first at 393px with complete 320px–1440px responsiveness.

---

## 1. Single source of truth

Every colour, shadow and font in the app resolves to a CSS custom property declared in
[`src/index.css`](../src/index.css). There are **no hard-coded colours in any component**
(the only literals left are `src/hooks/useTheme.jsx`, which writes the `<meta name="theme-color">`
value and must be a plain hex, and `index.html`'s static fallbacks — both mirror `--bg`).

Themes resolve in three states:
`:root` (dark default) → `:root[data-theme="light"]` (explicit light) → `@media (prefers-color-scheme: light) :root:not([data-theme="dark"])`.
The toggle lives in `ThemeProvider` ([`src/hooks/useTheme.jsx`](../src/hooks/useTheme.jsx)) with
`localStorage` persistence, surfaced by `<ThemeToggleButton />` pinned in headers.

---

## 2. Colour tokens ("Filter Coffee" Palette)

| Token | Role | Dark (`:root`) | Light (`[data-theme="light"]`) |
| --- | --- | --- | --- |
| `--bg` | Page canvas | `#1B1410` | `#FAF3E8` |
| `--surface` | Cards, nav, sheets | `#2A201A` | `#FFFFFF` |
| `--surface-2` | Secondary surfaces, wells | `#35291F` | `#F1E6D6` |
| `--border` | Hairline borders (1px) | `rgba(255, 255, 255, 0.10)` | `rgba(43, 29, 20, 0.12)` |
| `--border-strong` | Input / outline borders | `rgba(255, 255, 255, 0.18)` | `rgba(43, 29, 20, 0.22)` |
| `--text` | Primary headings & body | `#F6EEE3` | `#2B1D14` |
| `--text-secondary` | Secondary copy, captions | `#D4C5B5` | `#4A3B30` |
| `--muted` | Muted labels, placeholders | `#B9A898` | `#6B5646` |
| `--primary` | Main amber accent | `#D98E4A` | `#D98E4A` |
| `--on-primary` | Ink on primary | `#1F1209` | `#1F1209` |
| `--link` | Link / accent text | `#E5A367` | `#9A5A1F` |
| `--accent-green` / `-text` | Positive status / incoming | `#5FA37B` / `#7DBB97` | `#3F7D5C` / `#3F7D5C` |
| `--accent-red` / `-text` | Danger status / outgoing | `#D1493F` / `#E57368` | `#B83A30` / `#B83A30` |

---

## 3. Typography

- **Display & Headings**: `Wix Madefor Display` (weights 600, 700, 800).
- **Body & Controls**: `Wix Madefor Text` (weights 400, 500, 600).
- **Kannada**: `Noto Sans Kannada` (weights 400, 600, 700) for Kannada strings and tags.
- **Numerals**: `.ksl-num` (`tabular-nums`) on all currency values, counters, and dates.

---

## 4. Responsive contract (Strictly enforced)

- Mobile-first, designed at **393px**, verified from **320px** up with 0px horizontal overflow.
- `100dvh` only (`min-h-dvh` / `max-h-dvh`), never `100vh`.
- Every button, tab, menu item and input is at least **44×44px** with at least 8px between targets.
- Inputs are at least 16px to prevent iOS Safari auto-zoom.
- Bottom tab bar on phones; persistent sidebar from `md` up.
- Tables become stacked cards; modals become full-screen sheets on phones.
- Safe areas respected via `viewport-fit=cover` and `env(safe-area-inset-*)`.
