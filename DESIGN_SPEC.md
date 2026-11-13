# Reference Design Spec — `webvision-wine.vercel.app`

> Observational spec of an external reference site, written for comparison purposes.
> **Nothing in this document has been applied to the KSL codebase.**

## Provenance and confidence

**No screenshots or CSS were attached to the request** — the message contained only the URL, so nothing in this spec comes from attachments.

I also have no browser in this session, so I could not open the site at a 393px viewport or see it rendered. What I *could* do is fetch the deployed assets directly over the network and read them:

| Source | URL | Size |
| --- | --- | --- |
| HTML shell | `/` | 2,854 B |
| Stylesheet | `/assets/index-0nNbFSPQ.css` | 211,523 B |
| App bundle | `/assets/index-K8seYVip.js` | 258,502 B |
| Motion bundle | `/assets/motion-IDL1AvL0.js` | 143,168 B |

Every hex value, duration, easing curve and keyframe below is **read verbatim from the shipped CSS**, so the token-level facts are reliable. What is *not* reliable — and is marked **UNKNOWN** throughout — is anything that depends on seeing the page: which components actually appear at 393px, visual hierarchy, how animations feel, and which React component owns which animation (the JS is minified).

Colour values appear in the CSS in Lightning CSS's shortened hex form. `#8b5cf629` means `#8b5cf6` at alpha `0x29` (16%); I expand these inline below.

---

## 1. Colour palette

The site ships **dark as the `:root` default**, with light applied via `[data-theme="light"]`. An inline bootstrap script in `<head>` reads `localStorage["webvision.theme"]`, falling back to `prefers-color-scheme: light` → light, otherwise dark — so an undecided visitor on a dark OS lands in dark.

### Core tokens

| Token | Dark (`:root`) | Light (`[data-theme=light]`) |
| --- | --- | --- |
| `--bg` | `#0a0a0f` | `#e8e8f2` |
| `--surface` | `#14131f` | `#f3f3f8` |
| `--card-bg` | *(falls back to `--surface`)* | `#fdfdfd` |
| `--border` | `#27253a` | `#d4d6e4` |
| `--card-border` | *(falls back to `--border`)* | `rgba(109,74,255,0.14)` |
| `--text` (body) | `#cac6d6` | `#383a50` |
| `--muted` | `#9591a8` | `#63667e` |
| `--text-h` (headings) | `#ffffff` | `#111226` |
| `--color-primary` | `#8b5cf6` | `#6d4aff` |
| `--color-primary-contrast` | `#ffffff` | `#ffffff` |
| `--color-primary-soft` | `rgba(139,92,246,0.16)` | `rgba(109,74,255,0.10)` |

### Status colours

| Token | Dark | Light |
| --- | --- | --- |
| `--color-alert` (good) | `#4ade80` | `#15803d` |
| `--color-mild` (warn text) | `#fbbf24` | `#b45309` |
| `--color-mild-fill` | `#fbbf24` | `#f59e0b` |
| `--color-high` (danger) | `#f87171` | `#dc2626` |

Note the light theme darkens status *text* colours while keeping a brighter `--color-mild-fill` for filled shapes — a deliberate split between ink and fill.

### Gradients (two, both 135°)

```css
--gradient-accent: linear-gradient(135deg, #a855f7, #3b82f6);  /* dark  */
--gradient-accent: linear-gradient(135deg, #6d4aff, #3b82f6);  /* light */
--gradient-button: linear-gradient(135deg, #7c3aed, #2563eb);  /* both themes */
--color-accent-from / --color-accent-to                        /* same stops as above */
```

`--gradient-button` is identical in both themes — the primary button keeps the same violet→blue fill regardless of mode.

### Landing-page-only tokens (light theme; dark equivalents **UNKNOWN**)

These are declared inside `[data-theme=light]` and I found no dark counterparts in the stylesheet, which suggests the landing surface is light-specific or the dark case falls through to the core tokens:

```css
--landing-bg: radial-gradient(ellipse 80% 40% at 50% 100%, rgba(220,180,205,0.22), transparent 70%),
              linear-gradient(180deg, #e4e2f3 0%, #d8e2f0 100%);
--landing-text-h: #171836;   --landing-text: #4a4c6a;
--landing-card-bg: rgba(255,255,255,0.82);
--landing-card-border: rgba(109,74,255,0.15);
--landing-card-shadow: 0 6px 20px -6px rgba(50,40,90,0.12), 0 2px 8px -2px rgba(50,40,90,0.08);
--landing-tint-a: rgba(228,226,245,0.80);
--landing-tint-b: rgba(218,228,245,0.80);
--landing-tint-c: rgba(232,225,245,0.50);
--landing-grid-line: rgba(109,74,255,0.12);
```

### Ambient background effects

The `<body>` in light mode stacks **six** background layers, `background-attachment: fixed`:

1. A radial vignette fading to `--bg` from 45% outward.
2. A 420px lilac blob at `8% 6%` — `--blob-lilac: #b8a6f0` at 13% via `color-mix`.
3. A 420px sky blob at `92% 94%` — `--blob-sky: #92bfe6` at 13%.
4. + 5. A 24×24px grid from two 1px linear-gradient lines (`--app-bg-line: rgba(109,74,255,0.06)`).
6. A 24×24px dot grid (`--app-bg-dot: rgba(109,74,255,0.07)`).

Two further blob tokens exist but I did not find them used in the body stack: `--blob-mint: #9ad8c8`, `--blob-pink: #e8b6cc`.

### Glow

One explicit glow token: `--eye-glow: radial-gradient(circle, rgba(180,160,250,0.40) 0%, rgba(140,190,250,0.25) 50%, transparent 75%)`.

There is also a large `--eye-*` palette (~18 tokens: `--eye-navy`, `--eye-violet #6d4aff`, `--eye-cyan`, `--eye-iris-outer/inner`, `--eye-pupil`, `--eye-lid`, `--eye-lash`, `--eye-rgb-cyan #00e5ff`, `--eye-rgb-magenta #ff2bd6`, …) driving an eye-shaped brand illustration, plus an `--overlay-*` set for an overlay/HUD surface (`--overlay-border: rgba(255,255,255,0.18)`, `--overlay-shadow: 0 6px 16px rgba(0,0,0,0.45), 0 2px 6px rgba(0,0,0,0.35)`).

---

## 2. Typography

### Families — self-hosted `@font-face`, `font-display: swap`

```css
--font-sans:    "Geist Pixel", "Geist Variable", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
--font-mono:    "Geist Pixel", "Geist Mono Variable", ui-monospace, Consolas, monospace;
--font-display: "Geist Pixel", var(--font-sans);
```

Three faces are declared: **Geist Pixel**, **Geist Variable**, **Geist Mono Variable**. "Geist Pixel" sits first in all three stacks — likely a custom display face with the Geist variable families as the workhorse fallback.

Root default: `font: 18px/145% var(--font-sans)` with `letter-spacing: 0.3px`.

### Scale — fully fluid, `clamp()` at every step

| Token | Value | Range |
| --- | --- | --- |
| `--text-xs` | `clamp(13px, .9vw + 11px, 15px)` | 13 → 15 |
| `--text-sm` | `clamp(15px, 1vw + 12px, 17px)` | 15 → 17 |
| `--text-base` | `clamp(17px, 1.1vw + 13px, 20px)` | 17 → 20 |
| `--text-md` | `clamp(19px, 1.3vw + 15px, 23px)` | 19 → 23 |
| `--text-lg` | `clamp(22px, 1.6vw + 16px, 27px)` | 22 → 27 |
| `--text-xl` | `clamp(26px, 2.2vw + 18px, 35px)` | 26 → 35 |
| `--text-2xl` | `clamp(30px, 3vw + 20px, 43px)` | 30 → 43 |
| `--text-3xl` | `clamp(36px, 4vw + 22px, 58px)` | 36 → 58 |
| `--text-4xl` | `clamp(44px, 6vw + 24px, 82px)` | 44 → 82 |

At **393px** the `vw` term is small, so most sizes sit at or near their floor: body ≈ 17px, `--text-sm` ≈ 15px, `--text-xs` ≈ 13px.

`h1 { font-weight: 800; font-size: clamp(32px, 6vw + 16px, var(--text-4xl)); line-height: 1.05; margin: var(--space-6) 0 }` — on mobile `h1` drops its margin to `var(--space-4)`.

### Weights (by frequency in the stylesheet)

`600` (72 uses) ≫ `700` (45) > `500` (18) > `100` (11) > `400` (7) > `800` (3) > `450` (1).

600 is the workhorse — buttons, nav, most headings. 800 is reserved for `h1`. The 11 uses of weight `100` are notable and probably belong to a thin display treatment (**UNKNOWN** which element).

### Line-heights

`1.2` (16 uses) and `1.25` (10) dominate for headings; `1.4`/`1.35` for mid-sized text; `1.5`/`1.55`/`1.45` for body copy; `1` for tight numeric/label rows. Root is `145%`.

### Letter-spacing

Tight on large headings, wide on small caps-style labels:

| Value | Uses | Typical role |
| --- | --- | --- |
| `.02em` | 12 | Small labels |
| `.05em` | 10 | Eyebrow / caps labels |
| `.04em` | 8 | Caps labels |
| `.08em` | 7 | Widest — tiny caps |
| `-.01em` | 6 | Headings |
| `.06em` | 5 | Caps labels |
| `-.02em` | 5 | Largest headings |
| `.01em` | 5 | Body-adjacent |

So the rule is roughly: **−0.01em to −0.02em for display headings, 0.3px default for body, +0.02em to +0.08em for small uppercase labels.**

---

## 3. Shape and depth

### Radii

```css
--radius-sm: 6px;  --radius-md: 10px;  --radius-lg: 16px;  --radius-full: 999px;
```

Buttons use `--radius-full` (fully pill), cards use `--radius-md` (10px) in the base rule and `--radius-lg` (16px) in a glass variant, inputs use `--radius-md`.

### Borders

Uniformly `1px solid`, using `--border` or `--card-border`. No thick or multi-stop borders found. Some glass surfaces soften the border with `color-mix(in srgb, var(--card-border) 85%, transparent)`.

### Shadows

```css
/* dark  */ --shadow-sm: 0 1px 2px rgba(0,0,0,0.30), 0 1px 3px rgba(0,0,0,0.35);
/* dark  */ --shadow-md: 0 6px 16px rgba(0,0,0,0.45), 0 2px 6px rgba(0,0,0,0.35);
/* light */ --shadow-sm: 0 1px 2px rgba(20,15,25,0.06), 0 1px 3px rgba(20,15,25,0.08);
/* light */ --shadow-md: 0 4px 10px rgba(20,15,25,0.10), 0 2px 4px rgba(20,15,25,0.08);
```

Dark shadows are *stronger* than light ones here — the opposite of the convention of dropping shadows in dark mode.

One bespoke auth-card shadow stacks a spread ring and a coloured glow:
`0 20px 48px -12px rgba(90,80,120,0.14), 0 0 0 1px rgba(0,0,0,0.04), 0 0 32px -4px rgba(139,92,246,0.08)`.

### Glassmorphism — yes, extensively

`backdrop-filter` appears **39 times**, at: `blur(4px)` ×1, `blur(6px)` ×1, `blur(8px)` ×8, `blur(10px)` ×15, `blur(12px)` ×4, `blur(14px)` ×2, `blur(16px)` ×1, `blur(20px)` ×4, plus `none` ×4 (explicit opt-outs, one `!important`).

`blur(10px)` is the house default. Glass surfaces pair the blur with a `color-mix` translucent background, e.g.:

```css
.card {
  background: color-mix(in srgb, var(--card-bg, var(--surface)) 82%, transparent);
  backdrop-filter: blur(12px);
  border: 1px solid color-mix(in srgb, var(--card-border, var(--border)) 85%, transparent);
  border-radius: var(--radius-lg, 12px);
  box-shadow: 0 2px 8px -2px rgba(0,0,0,0.25);
}
```

The site header animates its own `backdrop-filter` as a transition property — it is transparent at the top of the page and frosts on scroll. **UNKNOWN**: the exact scroll threshold and the before/after background values.

---

## 4. Spacing

A hybrid scale — fixed at the small end, fluid from `--space-4` up:

```css
--space-1: 4px;   --space-2: 8px;   --space-3: 12px;
--space-4: clamp(14px, 1.2vw + 10px, 16px);
--space-5: clamp(16px, 1.5vw + 12px, 20px);
--space-6: clamp(18px, 2vw + 14px, 24px);
--space-8: clamp(24px, 2.8vw + 16px, 32px);
```

At 393px: `--space-4` ≈ 14.7px, `--space-5` ≈ 17.9px, `--space-6` ≈ 21.9px, `--space-8` ≈ 27px.

**Safe areas** are tokenised rather than inlined:

```css
--safe-top: env(safe-area-inset-top, 0px);      --safe-bottom: env(safe-area-inset-bottom, 0px);
--safe-left: env(safe-area-inset-left, 0px);    --safe-right: env(safe-area-inset-right, 0px);
```

`<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">` — with an HTML comment explaining that `viewport-fit=cover` is required for the insets to report nonzero.

**Card padding**: `var(--space-3)` (12px) in the base `.card`; the glass variant uses `18px 14px` with `min-height: 96px`.

**Bottom-nav clearance**: `.app-shell-body { padding-bottom: calc(64px + var(--safe-bottom)); min-height: calc(100dvh - 140px) }`, tightening to `calc(46px + var(--safe-bottom))` / `calc(100dvh - 94px)` at a smaller breakpoint. `dvh` throughout, never `vh`.

**Page side gutters**: **UNKNOWN** — I found no single container rule that sets them; they appear to be distributed across section-level classes I could not attribute without seeing the DOM.

---

## 5. Components

### Buttons

```css
.btn {
  display: inline-flex; justify-content: center; align-items: center; gap: var(--space-2);
  min-height: 44px; padding: 0 var(--space-5);
  font-family: var(--font-sans); font-size: var(--text-sm); font-weight: 600;
  border-radius: var(--radius-full);
  border: 1px solid var(--border); background: var(--surface); color: var(--text-h);
  cursor: pointer;
  transition: background, border-color, box-shadow, transform, opacity
              var(--duration-fast) var(--ease-standard);
}
.btn-primary   { background: var(--gradient-button); color: #fff; border-color: transparent; }
.btn-secondary { background: none; border-color: var(--color-primary); color: var(--text-h); }
.btn:active:not(:disabled) { transform: scale(.97); }
.btn:focus-visible         { outline: 2px solid var(--color-primary); outline-offset: 2px; }
```

Base is **44px min-height, pill, weight 600**. Five responsive/contextual overrides shrink it: `40px/13px`, `38px/12px` (with `--radius-md`, overriding the pill), `26px/11px`, `22px/10px`, and a full-width variant (`width: 100%; justify-content: center`). The 26px and 22px variants are **below a 44px touch target** — presumably desktop-only or non-primary affordances, but **UNKNOWN** which.

Hover state: **UNKNOWN** — `background`/`border-color`/`box-shadow` are all in the transition list, so hover almost certainly changes them, but I did not isolate the `:hover` rule.

### Inputs

```css
input, select {
  width: 100%; min-height: 44px; padding: 0 var(--space-3); box-sizing: border-box;
  font-family: var(--font-sans); font-size: var(--text-sm); color: var(--text-h);
  background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-md);
}
:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
```

A denser `36px` select variant exists. The auth form uses a bespoke input: `padding: 11px 14px 11px 40px` (left pad for a leading icon), `background: rgba(15,17,34,0.85)`, `border: 1px solid rgba(139,92,246,0.30)`, `transition: border-color .2s, box-shadow .2s`. A nice touch: `:focus-within` on the wrapper recolours the leading icon to `--color-primary`.

**Note:** `--text-sm` floors at **15px**, which is below the 16px iOS no-zoom threshold.

### Cards

Base: `padding: var(--space-3); border-radius: var(--radius-md); background: var(--card-bg, var(--surface)); border: 1px solid var(--card-border, var(--border)); box-shadow: var(--shadow-sm)`.

Landing variant: `--landing-card-bg` (82% white) + `--landing-card-border` + `--landing-card-shadow` + `backdrop-filter: blur(10px)`.

Interactive glass variant: `transition: transform .2s cubic-bezier(.16,1,.3,1), border-color .2s, box-shadow .2s` — note the **custom expo-out curve** for transform only, distinct from the global `--ease-standard`.

### Nav

```css
.app-nav-item {
  display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 2px;
  width: 100%; min-height: 44px; padding: var(--space-1);
  border: none; background: none; border-radius: var(--radius-md); color: var(--muted);
  transition: color, background var(--duration-fast) var(--ease-standard);
}
```

A row-direction variant (`justify-content: flex-start; gap: var(--space-2); padding: 0 var(--space-3)`) serves the desktop sidebar. Sidebar width is **220px**, collapsing to **64px** (`.app-shell-body` margin-left animates over `--duration-base`).

`.site-header` pads with `--safe-top` / `--safe-left` / `--safe-right` and transitions `background`, `border-color`, `backdrop-filter` and `box-shadow` over `--duration-base`.

Active-state styling for nav items: **UNKNOWN** (only the resting state was isolated).

### Badges / pills

There is **no generic `.badge` class**. The nearest equivalent is a chip system:

```css
.chip-tag      { border-radius: var(--radius-full); background: var(--color-primary-soft);
                 color: var(--color-primary); padding: 1px 5px; font-size: 9px; font-weight: 700; }
.chip-tag-good { background: color-mix(in srgb, var(--color-alert) 16%, transparent);
                 color: var(--color-alert); }
.chip-label    { color: var(--muted); font-weight: 500; }
.chip-value    { color: var(--text-h); font-weight: 700; }
```

The pattern is **soft tint at ~16% + full-strength text of the same hue** — never a saturated fill. At 9px these are very small; **UNKNOWN** whether they appear at that size on mobile.

---

## 6. Motion

### Global timing tokens

```css
--duration-fast: 0.12s;   --duration-base: 0.2s;   --duration-slow: 0.35s;
--ease-standard: cubic-bezier(.4, 0, .2, 1);   /* Material standard */
```

Two curves escape the token: `cubic-bezier(.16,1,.3,1)` (expo-out, used for card transform lifts and a width transition) and `cubic-bezier(.4,0,.6,1)` (a pulsing dot).

### Transitions (by frequency)

| Declaration | Uses |
| --- | --- |
| `all var(--duration-fast) var(--ease-standard)` | 10 |
| `all .2s` | 7 |
| `transform var(--duration-fast) var(--ease-standard)` | 3 |
| `transform var(--duration-base) var(--ease-standard)` | 3 |
| `color var(--duration-fast,.15s) ease` | 3 |
| `background var(--duration-fast) var(--ease-standard)` | 3 |
| `opacity .25s, width .35s cubic-bezier(.16,1,.3,1), box-shadow .25s` | 2 |
| `transform .5s steps(5,end)` | 1 |

Durations cluster at **0.12s for feedback, 0.2s for state changes, 0.35–0.5s for entrances**. The `steps(5,end)` transition is a deliberately chunky, pixel-art-style movement — consistent with the "Geist Pixel" display font.

### CSS keyframes — 60 named animations

**Page transitions** (CSS, not the motion library):

| Name | Keyframes | Timing |
| --- | --- | --- |
| `page-in` | `opacity 0→1`, `translateY(8px) scale(.98)` → `none` | `.5s var(--ease-standard) both` |
| `page-out` | `opacity 1→0`, `none` → `translateY(-8px) scale(1.02)` | `.5s var(--ease-standard) both` |

**Entrances** — all `var(--duration-base) var(--ease-standard) both` (0.2s) unless noted:

`fade-in` (opacity only) · `feature-modal-in` (`translate(-50%,-48%) scale(.98)` → `translate(-50%,-50%) scale(1)`) · `feature-modal-in-mobile` · `feature-backdrop-in` (`--duration-fast`) · `auth-modal-in` · `mobile-nav-drawer-in` (`translateX(-16px)` + fade) · `settings-drawer-in` · `control-bar-in` · `calibration-prompt-in` / `-out` · `account-popover-in` / `-in-up` (`--duration-fast`) · `control-btn-tooltip-in` (`--duration-fast`) · `calibration-tooltip-in` (`--duration-fast`) · `dynamic-island-in` / `-out` · `driver-modal-pop` · `live-metrics-expand` · `recent-events-expand` · `driver-fade-in` (`.25s`).

**Theme toggle** — a circular clip-path wipe originating at the toggle's own coordinates:

```css
@keyframes theme-reveal {
  from { clip-path: circle(0px at var(--theme-toggle-x,50%) var(--theme-toggle-y,50%)); }
  to   { clip-path: circle(var(--theme-toggle-radius,150%) at var(--theme-toggle-x,50%) var(--theme-toggle-y,50%)); }
}
/* theme-reveal .5s var(--ease-standard) */
```

**Ambient / infinite loops:**

| Name | Timing | Notes |
| --- | --- | --- |
| `aurora-drift-1…4` | 24s / 28s / 24s / 26s `ease-in-out infinite alternate` | Four drifting blobs, deliberately co-prime-ish durations so they never resync. `translate(40px,30px) rotate(12deg)` |
| `marquee-scroll` | 70s `linear infinite` | `translateX(calc(-100% / var(--marquee-copies,2)))` |
| `eye-scanner-rotate` | 28s `linear infinite` | |
| `reticle-spin` | 7s and 26s `linear infinite` | Two speeds |
| `eye-hero-sway-rotate` | 9s `ease-in-out infinite` | |
| `logo-eye-blink` | 5s `ease-in-out infinite` | |
| `pulse-dot`, `live-pulse-dot`, `hero-beta-pulse`, `biometric-pulse`, `driver-badge-pulse` | 2s `ease-in-out infinite` | A shared 2s pulse rhythm |
| `sparkline-dot-pulse` | 2s `cubic-bezier(.4,0,.6,1) infinite` | |
| `video-alert-pulse` | 1.6s `var(--ease-standard) infinite` | |
| `driver-hud-edge-pulse` | 1s `ease-in-out infinite` | Gated behind `prefers-reduced-motion: no-preference` |

Others not individually timed here: `eye-blink-lid`, `eye-pixel-dropout`, `eye-rgb-jitter`, `eye-slice-shift`, `eye-sparkline-scroll`, `eye-brackets-pulse`, `fatigue-gauge-spin`, `calibration-scan`, `slide-to-start-shimmer` / `-complete`, `video-skeleton-shimmer`, `spin`, `spinner-rotate`, `driver-dot-pulse`, `driver-alert-appear-mobile` / `-landscape`, `logo-ring-spin`, `privacy-live-pulse`, `recent-events-pill-pulse`.

### Stagger

Only **two** stagger declarations exist in CSS, both on one effect:
`animation-delay: var(--slice-delay, 0s)` and `animation-delay: calc(.24s + var(--slice-delay, 0s))` — a per-element custom property, so the stagger step is set in JS. **UNKNOWN**: the step value and which list uses it. No generic nth-child stagger ladder is present.

### Library vs CSS

The deploy ships a dedicated **`motion` bundle (Framer Motion, 143KB)**. In the app bundle I can confirm the strings `whileInView`, `whileHover`, `whileTap` and `IntersectionObserver` are all present — so **scroll reveals and hover/tap feedback do use the library**, in addition to the 60 CSS keyframes.

**UNKNOWN**: which components use which props, and the actual spring/tween configs — the bundle is minified and the values are not greppable as literals. If you want these, the honest way to get them is DevTools on the live site, not static analysis.

**Division of labour, as far as I can tell:** CSS owns page transitions, modal/drawer/tooltip entrances, and every ambient loop; Framer Motion owns scroll-triggered reveals and pointer feedback.

### Reduced motion

A global kill-switch plus seven targeted overrides:

```css
@media (prefers-reduced-motion: reduce) {
  *, ::before, ::after {
    scroll-behavior: auto !important;
    transition-duration: .001ms !important;
    animation-duration: .001ms !important;
    animation-iteration-count: 1 !important;
  }
}
```

The targeted blocks go further than disabling — the marquee, for example, doesn't just stop: it drops its min-height, switches to `flex-wrap: wrap` with centred content, and `display: none`s the duplicated `aria-hidden` lap, so it reflows into a static wrapped list instead of a frozen scroller. The nav drawer, site header, driver launch button and app sidebar each get `transition: none !important` / `animation: none !important`.

---

## What remains UNKNOWN

Everything below needs either the screenshots or a real browser:

- **All rendered appearance** — layout at 360/393/430px, visual hierarchy, which components are even present on mobile.
- **Page side gutters** — no single container rule found.
- **Dark-theme landing tokens** — only the light set is declared.
- **Hover states for buttons and cards**, and nav **active** styling.
- **Header scroll threshold** and its before/after background.
- **Framer Motion configs** — per-component props, spring stiffness/damping, `whileInView` viewport margins, stagger step.
- **Which elements use `font-weight: 100`**, the 9px chips, and the sub-44px button variants.
- Whether the sub-44px buttons and 15px inputs are mobile-reachable (both would be accessibility problems on a phone: tap target and iOS auto-zoom respectively).

---

## Files changed

Only this file (`DESIGN_SPEC.md`) was created. **No other file in the repository was read for modification, edited, or deleted.** No code changes were made, as instructed.
