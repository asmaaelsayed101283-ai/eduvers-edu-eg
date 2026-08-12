# EduVerse — Phase 1: Lesson Persistence & Publishing Fix

## Root cause (two distinct bugs, both in the data-entry path — not storage/publishing/reading)

The storage and publishing pipeline itself (`eduverse:teacher-content` in
localStorage, read by both `js/teacher-dashboard.js` and `js/content-store.js`,
gated by a `published` flag, listed per-unit by `js/units.js`) was already sound
going into this phase. Tracing the exact scenario in the brief — *"English lesson +
PDF → save/publish → student can't find it"* — found two real, separate bugs:

1. **The lesson's Unit dropdown was unfiltered and unlabeled.**
   `openLessonModal()` populated `#lessonUnitSelect` from `content.units` — *every*
   unit from *every* subject, in one flat list, showing only the unit title (no
   subject name). A teacher creating an "English" lesson had no way to tell a
   Science unit from an English unit in that list. Pick the wrong one (easy to do —
   nothing marked which subject a unit belonged to) and the lesson saves and
   publishes *successfully*, but is filed under the wrong subject's unit — so it
   never appears under English → Unit → Published Lessons, because it was never
   actually attached there. This matches "lesson is missing" exactly: the lesson
   isn't lost, it's mis-filed and invisible in the place a teacher/student would
   look for it.

2. **There was no real PDF *attachment* — only a URL text field.** `lessonPdfInput`
   was a plain `<input type="text">` for pasting an externally-hosted link. There
   was no file-upload path for a PDF at all, so "attaching" one during testing
   (most plausibly via the Lesson Generator's file picker, which only extracts text
   for pre-filling other fields and discards the original file) never actually
   stored anything durable. Requirement #4 anticipated this correctly: a working
   attachment flow needed a persistence strategy that survives refresh — which
   didn't exist yet, rather than a blob-URL regression in existing code (`grep`
   confirmed no `createObjectURL` was ever used for PDFs anywhere in the project).

A prior phase had already fixed a *third*, related bug (silent `QuotaExceededError`
on `saveContent()` from an uncompressed cover-image upload) — verified still in
place and working; not re-broken by this phase's changes.

## Files changed

- `js/teacher-dashboard.js`
  - Lesson modal: `#lessonUnitSelect` now renders `<optgroup>` per subject
    (icon + name), so a unit's subject is always visible before picking it.
  - Lesson modal: added a real `#lessonPdfUpload` file input (`accept="application/pdf"`)
    next to the existing URL field, with its own preview line and a live upload
    handler that reads the file into a persistent base64 data URL via
    `FileReader.readAsDataURL()` — never a `URL.createObjectURL()` blob URL.
  - Added a 3MB size guard on the PDF upload (PDFs can't be re-compressed the way
    images can; a clear Arabic warning tells the teacher to use an external link
    for anything larger, instead of failing silently).
  - Save handler: `pdf = draft.pdf || <url field value>` — an uploaded file takes
    priority over a typed URL; either way it flows through the exact same
    `fields.pdf` → `saveContent()` path already protected by the earlier
    success/failure toast fix.
- `js/lesson-engine.js`
  - `buildPdfEmbedHtml()`: adds a `download="lesson.pdf"` attribute on the
    "open in new window" link when the stored value is a `data:` URL, since some
    mobile browsers don't reliably preview inline `data:` PDFs the way they do a
    hosted URL.
- `PHASE1_REPORT.md` — this file.

**Not touched:** login, Teacher/Student Dashboard layout, Subjects/Units pages'
structure, Lesson Engine's rendering design, Quiz, Games, Virtual Lab, Progress,
XP/Stars/Coins/Badges, Certificate, EduBot — all confirmed unchanged and re-verified
working (see §Tests).

## Storage solution

Unchanged from the existing architecture, per the "do not redesign" instruction:
one `localStorage` key (`eduverse:teacher-content`), one writer
(`js/teacher-dashboard.js`), one read-only reader (`js/content-store.js`). No new
storage layer was introduced. A PDF is now stored as a base64 `data:` URL **inside
the lesson object itself** — the same JSON blob as the rest of the lesson — so it
persists, migrates, and gets included in every existing save/load/publish path
automatically, with no separate file-storage mechanism to keep in sync.

## Publishing flow

Unchanged from the prior phase: a lesson defaults to `status: "draft"`,
`published: false`; the dashboard's 🚀/⛔ toggle flips both fields and re-saves;
`ContentStore.getPublishedLessons(unitId)` is the one function the student-facing
Units page reads from. This phase didn't touch that gate — it fixed *what gets
written* (the correct `unitId`, and a real `pdf` value) so what the gate reveals to
students is actually correct.

## PDF persistence solution

File → `FileReader.readAsDataURL()` → base64 string stored as `lesson.pdf` →
same `localStorage` write as the rest of the lesson → read back identically on
every future load, by any device using *this same browser's storage* (see
limitations). No blob URLs, no temporary object references, no separate file
storage. Existing lessons that already had a plain hosted URL in `pdf` are
completely unaffected — a URL string and a `data:` string are both just strings to
every part of the app that reads `lesson.pdf` (`buildPdfEmbedHtml`, the "open in
new window" link).

## Tests performed

No live browser is available in this environment, so verification was done by
**full static data-flow tracing**, re-reading each function in the actual chain end
to end, plus automated checks — not by clicking through the UI:

- Traced: teacher opens "+ إضافة درس" → picks subject-grouped unit → uploads PDF
  (`draft.pdf` set) → "حفظ" → `fields.pdf` uses `draft.pdf` → `content.lessons.push()`
  → `saveContent()` (now returns true/false, toast shown either way) → 🚀 publish →
  `togglePublishLesson()` → `saveContent()` again.
- Traced: student → `units.html?world=english` → `ContentStore.getUnits("english")`
  → `mapContentUnitToCard` → `getPublishedLessons(unit.id)` — confirmed the lesson
  now appears here because it's attached to the *correct* `unitId` (subject-grouped
  picker) — → per-lesson row rendered → click → `lesson-engine.html?lessonId=...`
  → `loadRealLessonIfPresent()` → `ContentStore.getLessonById()` → PDF block →
  `buildPdfEmbedHtml(lesson.pdf)` renders the stored base64 data directly (no
  network fetch, so it works even fully offline).
- Re-verified logout/login does not touch the `eduverse:teacher-content` key
  (`Auth.logout()` only clears `eduverse:auth`) — confirmed the lesson data itself
  is never touched by the login/logout cycle.
- Ran a full-project sweep: syntax-checked every `.js` file, brace-balance-checked
  every `.css` file, checked every `.html` file for duplicate `id`s and for any
  `<script src>`/`<link href>` pointing at a file that doesn't exist. All clean.
- Re-checked every existing feature this phase touches indirectly (Progress,
  Certificate, gamification, EduBot, mobile button sizing on the lesson list) for
  regressions — none found; the per-lesson-list CSS from the prior phase (fixed
  `min-height`, `box-sizing: border-box`, translate-only hover/active, no
  `transform: scale`) was re-confirmed unchanged and still safe.
- **Not done:** an actual browser session clicking through the exact 10-step
  sequence in the brief (create → save → publish → logout → student login → open →
  refresh → logout → login → still exists). This needs a real browser + a human or
  automated UI test runner, which isn't available here. Everything above is
  code-verified; treat it as strong evidence, not a substitute for one real
  click-through before shipping.

## Remaining limitations (disclosed, not hidden)

- **`localStorage` is per-browser, not shared across devices.** A lesson (and its
  attached PDF) published on the teacher's browser will not appear to a student
  using a different device/browser — there's no server. This is inherent to the
  "offline/static, no backend" requirement, not a bug, and applies to every
  EduVerse content type today, not just lessons.
- **PDF size is capped at ~3MB** in the upload path. A larger PDF must be hosted
  externally and linked via the URL field instead — there's no way to compress a
  PDF client-side the way an image can be downscaled, and a much larger file risks
  the same `QuotaExceededError` this phase was fixing in the first place.
- **Subject/unit cover-image uploads** (separate from the lesson cover image and
  the new PDF upload) still only produce a session-only preview and were not part
  of this phase's scope — flagged in the prior phase's report as a known follow-up,
  still true today.
- The Unit dropdown fix prevents *new* mis-filed lessons; it does not retroactively
  detect or repair any lesson that may already be attached to the wrong unit from
  before this fix. There's no reliable automated way to tell "wrong subject" apart
  from "teacher genuinely meant this" after the fact, so no automatic migration was
  attempted — a teacher can just re-open and re-save an affected lesson with the
  now-labeled dropdown.
