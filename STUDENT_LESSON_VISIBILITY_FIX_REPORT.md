# EduVerse — Student Lesson Visibility Bug: Root Cause & Fix

## Root cause

**Not a data or filtering bug.** Traced the full chain (`ContentStore.getPublishedLessons()`
→ `mapContentUnitToCard()` → `buildUnitCard()` → student Units page) by loading the
*actual* `js/content-store.js` and `js/units.js` files into a real JS engine and
feeding them a realistic English/Grade-7/Unit-1/published-lesson dataset — the exact
scenario in the bug report. Every function returned the correct result; the lesson
rendered correctly. Also confirmed a draft lesson in the same unit stays correctly
hidden while a published one in the same unit appears (see §Verification).

The actual bug is in `sw.js`, the PWA service worker, registered on every page via
`js/pwa.js`. It used a **pure cache-first** strategy for *every* same-origin file,
including the application's own `.html`/`.js`/`.css`:

```js
event.respondWith(
  caches.match(request).then((cached) => {
    if (cached) return cached;          // <-- stale file served forever, network never checked
    return fetch(request)...
  })
);
```

Once a student's browser had cached `js/units.js` and `js/content-store.js` under
`CACHE_NAME = "eduverse-shell-v5"`, it kept serving **that exact snapshot forever**
— regardless of how many times the underlying files were updated. `CACHE_NAME` was
last bumped for an earlier "unified grade levels" change, which was *before* the
entire draft/publish system, the per-lesson list rendering, and the PDF-persistence
work from the last two fix passes existed. Any returning student was silently stuck
running that old `units.js` — which had no concept of `getPublishedLessons()` at
all, or an older single-lesson-only rendering path — no matter what the teacher did
or how many times they republished. This is why "the teacher dashboard saves and
publishes correctly" and "the lesson opens by direct lessonId link" (both of those
pages' code may not have been cached yet, or the teacher tested from a fresh
session) while the student's unit list never updated.

This also explains "requires manually re-entering data" concerns some testers might
report: it isn't that localStorage lost the data — the *rendering code itself* was
frozen at an old version that couldn't display it.

## Files changed

- `sw.js` — **the actual fix.**
  - Bumped `CACHE_NAME` (`v5` → `v6`) to immediately invalidate any already-stale
    cache on next visit.
  - Split the fetch strategy in two: application code (`.html`, `.js`, `.css`,
    `manifest.json`, and any page navigation) is now **network-first** — always try
    the live file, fall back to the cache only when offline. Static assets (logo
    images, icons) keep the original cache-first strategy, since those rarely
    change and staleness there is harmless/desirable for speed. This is the
    structural fix: it removes the dependency on remembering to bump `CACHE_NAME`
    by hand every time app code changes — the exact mistake that caused this bug.
- `js/units.js` / `css/units.css` — cosmetic-only, addressing the explicit
  card-appearance requirements (title, icon, XP, completion status, a distinct
  "🚀 ابدأ الدرس" button) on the *same* per-lesson component added in the prior
  fix pass — upgraded from a plain single-line link into a proper card (icon
  badge, title + XP/status meta line, pill-style Start/Review button). No data
  logic changed here — confirmed via the same simulation harness before and after.

**Not touched:** `js/content-store.js`, `js/teacher-dashboard.js`,
`js/lesson-engine.js`, the draft/publish data model, save/publish flow, XP,
progress, games, Virtual Lab, Certificate, EduBot, or login/navigation — all
re-verified unchanged and correct.

## Verification (ran against the real project files, not just read)

Built a small Node harness that loads the actual `content-store.js` and `units.js`
source into a real JS engine (via `vm.runInThisContext`, with minimal
`window`/`localStorage`/`document` shims) and feeds it realistic data:

1. **English → Grade 7 → Unit 1 → published lesson** (the exact scenario requested):
   `ContentStore.getPublishedLessons()` correctly returns the lesson;
   `mapContentUnitToCard()` includes it in `lessonsList` with the correct
   `lesson-engine.html?world=english&lessonId=...` href; `buildUnitCard()` renders
   the new interactive card markup correctly.
2. **Draft stays hidden / published appears**, same unit, both lesson types
   present: `lessonsList` contained exactly the one published lesson — the draft
   was correctly excluded.
3. Re-ran the full-project static sweep: every `.js` file syntax-checked, every
   `.css` file brace-balance-checked. All clean.

**Not done:** an actual browser session (no browser available in this
environment). The simulation above exercises the *real, unmodified-except-as-noted*
application code with realistic data, which is strong evidence, but it cannot
observe an actual service worker install/activate/fetch lifecycle. Recommend one
real-browser smoke test after deploying: hard-refresh (or clear site data) once to
be certain any *already-installed* stale service worker on a specific test device
picks up `v6` — the fix itself doesn't require this, but a device that was mid-way
through a fetch when the update lands could take one extra reload to fully settle,
which is normal service-worker update behavior, not a bug.

## Why draft/published filtering itself was never the problem

`ContentStore.getPublishedLessons(unitId)` is exactly one line —
`getLessons(unitId).filter(l => l.published === true)` — matched by `unitId`
(exact string equality against the lesson's own `unitId` field, set once at save
time and never renamed) and `published` (a plain boolean, set explicitly by the
"🚀 حفظ ونشر للطلاب" button from the prior fix pass, never inferred or guessed).
No subject, grade, or lesson ID matching logic was changed in this pass — none of
it needed to be.
