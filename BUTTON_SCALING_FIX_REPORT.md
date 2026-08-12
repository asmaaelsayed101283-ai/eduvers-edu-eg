# EduVerse — Icon/Button Press-Scaling Bug Fix

## Scope of the search

Searched every `.css` file in the project for `scale(`, then cross-referenced every
single `:hover`, `:active`, and `:focus`/`:focus-visible` rule block specifically
for a `scale()` transform, a padding/border-width/font-size/line-height/width/height
change, or any other dimension-affecting property. Also searched every `.js` file
for `pointerdown`, `pointerup`, `touchstart`, `touchend`, and any JS that sets
`element.style.transform` or toggles a scale-related class on click/tap.

## Root cause found

Exactly **two** rules in the whole project actually applied `transform: scale()`
on a hover/tap interaction:

1. `css/lesson-engine.css` — `.read-aloud-btn:hover { transform: scale(1.1); ... }`
   (the 🔊 read-aloud icon used on learning cards, vocabulary cards, and examples).
2. `css/lesson-engine.css` — `.lesson-gallery__item:hover img { transform: scale(1.06); }`
   (image zoom inside the lesson content gallery).

Both are fixed now. Everything else that showed up in the initial `scale(` search
was **not** the reported bug — see "What was checked and intentionally left alone"
below for the full accounting, so nothing was changed based on assumption.

## Files changed

- `css/lesson-engine.css` — the only file changed.
  - `.read-aloud-btn:hover` — removed `transform: scale(1.1)`; kept the existing
    `background: rgba(58,123,255,0.15)` color feedback, which doesn't affect the
    button's box dimensions.
  - `.lesson-gallery__item:hover img` — removed `transform: scale(1.06)`; replaced
    with `filter: brightness(1.06)` (a lightness bump, not a dimension change) so
    hovering a gallery photo still gives visible feedback without the image (or its
    frame) rendering larger.

No other file needed a code change — see below.

## What was checked and intentionally left alone (with reasoning)

- **Ripple effects** (`.ripple`/`rippleGrow`, used on every `.has-ripple` button
  across the dashboard, units, and gamification pages): the ripple is a small
  decorative `<span>` injected by JS at the tap point, growing *inside* a
  parent with `overflow: hidden`. The button's own box never changes size —
  confirmed both in CSS (`.has-ripple { overflow: hidden; }`) and in the JS
  (`spawnRipple()` in `gamification.js`/`units.js` only sets styles on the new
  ripple `<span>`, never on the button itself). This is the "existing visual
  design" the brief says to preserve, not the reported bug.
- **Panel/modal/card "pop-in" animations** (EduBot's speech panel, the
  Certificate card, the Level-Up overlay, the Mission-Complete card, the Teacher
  Dashboard's modal, quiz-answer feedback): these scale a *newly-appearing panel*
  from ~0.85 → 1 when it opens — that's the panel's entrance transition, not the
  button that was tapped growing. The button that triggers them (EduBot's avatar,
  a "نشر" button, etc.) never itself changes size.
  - Quiz-answer cards specifically were re-checked since they were a past bug:
    `quizPop`/`quizShake` in `css/lesson1.css` (shared by `lesson-engine.html`) use
    only `box-shadow` and `translateX` — no `scale` at all. Already fully fixed
    from an earlier pass; re-confirmed still correct.
- **Ambient/decorative pulses** not tied to interaction (EduBot's avatar ring,
  the mission-progress dot for the *current* mission, the portal-transition burst,
  a diagram "hotspot" pulse, a hero illustration glow): these animate continuously
  via `@keyframes` regardless of touch/click, on elements that are either
  `aria-hidden`, not clickable, or a separate absolutely-positioned decorative
  layer behind a real button — not the tapped element itself.
- **`translateY`/`translateX` hover/active lifts** (buttons across `style.css`,
  `units.css`, `teacher-dashboard.css`, `gamification.css`, `learning-worlds.css`,
  `edubot.css`): kept, exactly per requirement #4 — these only reposition the
  element a few pixels; `getBoundingClientRect().width/height` is unaffected by a
  `transform: translate()`, and since transforms don't participate in layout flow,
  no neighboring element is pushed or shifted either.
- **`:focus-visible` outlines** (global `a/button/[tabindex]:focus-visible`, EduBot's
  avatar, form fields): `outline` is painted outside the box model (like
  `box-shadow`) and never affects layout/dimensions or neighbors — a required
  accessibility affordance, correctly left in place.
- **The one `pointerdown`/`pointerup` handler** in the project (`js/lesson1.js`,
  the drag-and-drop vocabulary chips): explicitly locks the chip's pixel width
  during drag (`chip.style.width = rect.width + "px"`) and never applies a scale
  transform. This is lesson *game* interaction logic, out of scope per "do not
  change lesson logic," and isn't a scaling bug regardless.
- Global `*, *::before, *::after { box-sizing: border-box; }` (`css/style.css`)
  was confirmed still in place — the foundational safeguard that prevents a
  border/padding change from ever growing an element's rendered size.

## Final re-audit (step 8, re-run after the fix)

- `scale(` across all CSS: only appears in entrance/celebration animations and the
  ripple effect described above — **zero** occurrences left inside any
  `:hover`/`:active`/`:focus` block.
- `:active`: two harmless matches (`.dragdrop-chip:active { cursor: grabbing; }` —
  cursor only; `.unit-lesson-card:hover, :active { transform: translateX(...) }` —
  position only).
- `:focus` / `:focus-visible`: outline/border-color/box-shadow only, confirmed no
  dimension changes anywhere.
- `pointerdown` / `touchstart`: one legitimate drag-handler, confirmed safe (above).
- `transform` inside any interactive state: **every remaining instance is
  `translateY()` or `translateX()`** — no `scale()` remains anywhere on an
  interactive element.

**Conclusion: no scale/size-changing interaction remains on any clickable
icon/button in the project.**

## Testing performed vs. not performed

No real browser (desktop or Android Chrome) is available in this environment, so
**no live tap/click testing was performed or is being claimed.** What was actually
done is a complete static source audit: every CSS rule attached to a `:hover`,
`:active`, or `:focus`/`:focus-visible` selector in every stylesheet was read and
classified by hand, cross-referenced against every JS event listener that touches
element style or classes on click/pointer/touch events. This reliably finds every
*rule* capable of causing the reported growth — it cannot observe actual rendered
pixel measurements on a device, so a manual on-device check (Android Chrome tap,
tap-and-hold, repeated taps, mouse click) is still recommended before considering
this fully closed, exactly as the brief asked not to over-claim.
