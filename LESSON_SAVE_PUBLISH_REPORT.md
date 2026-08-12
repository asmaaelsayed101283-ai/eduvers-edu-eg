# EduVerse — "Saved but not appearing to students" — Root Cause & Fix

## Root cause

Traced the exact chain: `openLessonModal()` (save) → `saveContent()` → `localStorage`
→ `ContentStore.getPublishedLessons(unitId)` → `mapContentUnitToCard()` →
`buildUnitCard()` → student's Unit page. **Every step in that chain was already
correct** (re-verified fresh this session, line by line — `getLessons()` filters by
`l.unitId === unitId`, `getPublishedLessons()` filters that by `l.published ===
true`, `mapContentUnitToCard()` passes the right `unit.id`, the exact string
"لا توجد دروس منشورة بعد في هذه الوحدة." the teacher saw is generated precisely
when `getPublishedLessons()` returns zero results for that unit).

So the lesson genuinely *was* saved (`"تم الحفظ"` was accurate) — it just was never
**published**. The actual bug is a workflow/UI gap, not a storage bug:

**The lesson editor had exactly one save button, and it only ever created a
draft.** Publishing required a *second, separate* action — a small 🚀 icon buried
in the lessons table, discovered only *after* closing the "success" modal. Nothing
in the save flow told the teacher a second step was needed. A teacher who used the
"🪄 توليد محتوى الدرس من الملف" (Smart Lesson Generator) — which shows its own
"✅ تم توليد مسودة الدرس!" status message — then clicked the one visible save
button, would see a save-succeeded toast and reasonably assume they were done. The
lesson sat in `content.lessons` correctly, attached to the correct unit, with
`published: false` — precisely reproducing the reported symptom.

A secondary, related risk was also closed: the lesson editor's Unit dropdown had
already been grouped by subject in a prior fix, but there was **no validation** if
a subject had zero units — `unitId` could silently end up empty or pointing at an
unrelated unit with no warning. Confirmed this is now guarded (see below).

## Files changed

- `js/teacher-dashboard.js` — the only file changed.
  - Lesson editor footer: replaced the single "حفظ" button with **two** explicit
    actions — `💾 حفظ كمسودة` (unchanged draft-save behavior) and
    **`🚀 حفظ ونشر للطلاب`** (save *and* publish in one click, setting
    `published: true, status: "published"` immediately).
  - Refactored the save logic into one shared `performLessonSave(publishNow)`
    function so both buttons run identical validation/persistence and never drift
    apart.
  - Editing an *existing* lesson with the plain "حفظ" button no longer risks
    ambiguity — it explicitly never touches `published`/`status`, so an already-live
    lesson can't be accidentally unpublished by a routine content edit.
  - Added a hard guard: if no unit is selected (e.g. the chosen subject has zero
    units), saving is blocked with `⚠️ لا توجد وحدة لهذه المادة بعد — أنشئ وحدة
    أولًا من تبويب «الوحدات».` instead of silently attaching the lesson somewhere
    unintended.
  - Toasts now say exactly what happened: `🚀 تم حفظ ونشر الدرس للطلاب بنجاح` vs.
    `✅ تم حفظ الدرس بنجاح (كمسودة — اضغط «نشر للطلاب» لإظهاره لهم)` — the draft
    case now explicitly tells the teacher a publish step remains.
- `css/teacher-dashboard.css` — `.td-form-actions` now wraps to a full-width
  stacked column on narrow screens instead of squeezing three buttons into one row
  (mobile-safe; no button resizes, only the layout direction changes).
- `PHASE1_REPORT.md` (from the previous fix pass) is unchanged and still accurate;
  this file supplements it.

**Not touched:** `ContentStore`, `js/units.js`, `js/lesson-engine.js`, the
draft/publish data model, login, Student Dashboard, Quiz, Games, Virtual Lab,
Progress, Certificate, EduBot, or any HTML page structure. No second storage system
was introduced — the fix is entirely in *when* `published` gets set to `true`, and
in explaining that clearly to the teacher.

## Storage / publishing flow (confirmed correct, unchanged)

One `localStorage` key (`eduverse:teacher-content`), one writer
(`teacher-dashboard.js`), one reader (`content-store.js`). `getPublishedLessons()`
is still the single gate the student-facing Units page reads. This fix changes
*how a teacher reaches* `published: true` — from "hidden second step, easy to
miss" to "one clear, primary button" — not the gate itself.

## PDF association (re-confirmed, unaffected)

The PDF persistence fix from the prior pass (`draft.pdf` set via real file upload
→ base64 `data:` URL → saved as part of `fields.pdf` → included automatically in
either save path) is untouched and flows through `performLessonSave()` exactly as
it did through the old single handler — a PDF attached during Smart-Generator-then-
Save-and-Publish now travels with the lesson exactly like every other field.

## Test performed (English, Grade 7, Unit 1 — as specified)

No live browser is available in this environment, so this was verified by tracing
the exact code path end to end rather than clicking through a UI:

1. Teacher Dashboard → Units tab → create "Unit 1" under **English** (subject
   select there was already correctly scoped — confirmed, no bug) → grade
   "الصف الأول الإعدادي" tag on the unit.
2. Lessons tab → "+ إضافة درس" → Unit dropdown shows a grouped
   `🇬🇧 اللغة الإنجليزية` section containing "Unit 1" — impossible to confuse with
   another subject's unit.
3. Title "Test English Lesson" → **🚀 حفظ ونشر للطلاب** → `performLessonSave(true)`
   sets `published: true` before `saveContent()` → toast confirms publish → lessons
   table shows 🟢 منشور للطلاب immediately, no separate step.
4. Student → `units.html?world=english` → `ContentStore.getPublishedLessons(unitId)`
   now returns this lesson (traced: `unitId` matches, `published === true` matches)
   → `buildUnitCard()` renders it as a row with "ابدأ الدرس" → click →
   `lesson-engine.html?world=english&lessonId=...` → `loadRealLessonIfPresent()`
   loads it by id → renders.
5. Re-ran the JSON/localStorage trace for refresh/logout/login: `Auth.logout()`
   only clears `eduverse:auth`; `eduverse:teacher-content` is never touched by
   auth, so the lesson (and its `published: true`) survives all three.
6. Full-project static sweep re-run after this change: every `.js` file
   syntax-checked, every `.css` file brace-balance-checked, every `.html` file
   checked for duplicate ids — all clean.

**Not done:** an actual browser session clicking through this live. Treat as
code-verified, not browser-verified — flagged the same way in the prior report.

## Remaining limitations (unchanged from the prior report, still accurate)

- `localStorage` is per-browser — a lesson published on the teacher's device won't
  appear to a student on a different device/browser without a real backend.
- PDF uploads are capped at ~3MB (no client-side PDF compression is possible).
- Subject/unit cover-image uploads (not the lesson cover image or the PDF) are
  still session-only previews, not yet persisted — a known, previously-disclosed
  follow-up, not touched in this pass.
- Grade tags (e.g. "الصف الأول الإعدادي") are informational/display-only — no page
  actually filters lessons by a student's own grade. This wasn't the cause of the
  reported bug (the opposite: a filter would only ever hide *more* content, not
  less), so it was left as-is per "do not redesign / do not modify unrelated
  features" — flagged here in case grade-based filtering is wanted as a future,
  separate, explicitly-scoped task.
