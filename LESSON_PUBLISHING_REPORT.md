# EduVerse — Lesson Persistence & Publishing Report (Phase 2)

## 1. What was actually broken

The project already had a working persistence *mechanism* — `js/teacher-dashboard.js`
and `js/content-store.js` both read/write the same `localStorage` key
(`eduverse:teacher-content`). The plumbing was sound. The actual bug:

**`js/teacher-dashboard.js` → lesson cover-image upload → `FileReader.readAsDataURL()`
with no compression.** A raw phone/camera photo (often 3–8MB) was base64-encoded and
pushed into the *same* `localStorage.setItem()` call as the entire lesson catalog.
That throws `QuotaExceededError` (most browsers cap origin storage around 5–10MB).
The old `saveContent()` caught that error **silently**:

```js
function saveContent() {
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(content)); }
  catch { /* localStorage unavailable — dashboard still works for this session */ }
}
```

The modal closed as if the save worked. Nothing was actually written. On the next
page load, `loadContent()` fell back to `defaultContent`, and the lesson was gone —
exactly the symptom reported ("does not remain saved," "disappears after reopening").

There was a second, separate gap: **no draft/published concept existed at all.**
Every lesson a teacher created was immediately visible to students (or rather, would
have been, if it had saved) — there was no way to hide work-in-progress content.

## 2. Files modified this phase

- `js/teacher-dashboard.js` — image compression, save-failure surfacing, draft/publish
  fields + toggle, status badges, toast confirmations on subject/unit/lesson save.
- `js/content-store.js` — `getPublishedLessons()`, legacy-lesson migration, published-only
  lesson counts.
- `js/units.js` — per-lesson list rendering (replacing "only the first lesson is
  reachable"), `lesson1.html` special-case preserved.
- `js/lesson-engine.js` — one-line fix so `totalLessons` (used by the progress bar)
  counts published lessons, not all lessons.
- `css/units.css` — `.unit-card__lessons` / `.unit-lesson-row` (fixed-dimension,
  translate-only interaction states).
- `css/teacher-dashboard.css` — `.td-status-tag` (draft/published badges).
- `teacher-dashboard.html` — added a "الحالة" (Status) column to the lessons table.
- `LESSON_PUBLISHING_REPORT.md` — this file.

**Not touched:** login, routing, gamification core, EduBot, Certificate, Virtual Lab,
the Lesson Page redesign from Phase 1, or `lesson1.html`'s own content.

## 3. Persistence mechanism

Still `localStorage`, per the existing offline/static architecture (no backend was
introduced, per the requirement). One key: `eduverse:teacher-content`, written by
`js/teacher-dashboard.js`, read by `js/content-store.js`. No new storage abstraction
was built from scratch — the task's own instruction ("prefer the existing storage
architecture if one already exists") was followed instead of introducing a
parallel `EduVerseLessonStore`, which would have duplicated and risked conflicting
with a system that was already 90% correct.

## 4. Lesson data structure (actual, not aspirational)

```js
{
  id: "lesson-xxxxxxx",
  unitId: "u-xxxxxxx",
  title, description, difficulty, grade,
  status: "draft" | "published",
  published: false | true,
  xp, coins,
  image, video, audio, pdf, ppt,
  objectives: [], vocabulary: [], quiz: [],
  homework, challenge, summary,
  sentences: [], diagramLabels: [],
  gameSettings: {}, virtualLab: {...},
  createdAt, updatedAt,
}
```

This adapts the brief's suggested shape to the fields the lesson editor and the
Lesson Page renderer already consume (`subject`/`unitName`/`teacherId` are resolved
via `unitId → unit.subjectId` and the signed-in teacher profile rather than stored
redundantly on every lesson — avoids drift if a unit is renamed). `version` was not
added — nothing in the app reads it and no migration currently needs it; noted as a
limitation below rather than added unused.

## 5. Teacher workflow

1. Teacher Dashboard → Lessons tab → "إضافة درس".
2. Fill in content (grade selector added last phase; status defaults to **Draft**).
3. "حفظ" → `saveContent()` is checked: success → `✅ تم حفظ الدرس بنجاح (كمسودة)`;
   failure (quota) → `⚠️ فشل الحفظ...` and the modal **stays open** so nothing is lost.
4. Lessons table shows a status badge (🟡 مسودة / 🟢 منشور) and a 🚀/⛔ toggle button
   per row. Clicking it flips `published`/`status`, re-saves, and shows
   `🚀 تم نشر الدرس للطلاب بنجاح` or `⛔ تم إلغاء نشر الدرس`. If the save itself fails,
   the toggle is rolled back rather than showing a false "published" state.

## 6. Student workflow

`units.html?world=<subject>` → each unit card now lists **every published lesson**
in that unit as its own row (title, ⭐ XP, ✅ done-state), not just the first one.
Clicking a row opens:
- `lesson1.html` directly for the one hand-authored flagship lesson (unchanged), or
- `lesson-engine.html?world=<subject>&lessonId=<id>` for every other real lesson,
  which loads that lesson's saved content via `ContentStore.getLessonById()`.

A unit with zero published lessons shows "🕓 لا توجد دروس منشورة بعد" instead of a
dead/broken button — no empty placeholders.

## 7. Progress & certificate

Unchanged systems, reused as instructed. `Progress.markLessonComplete(worldId,
lessonId, { totalLessons })` and `Certificate.show({...})` already fire from
`lesson-engine.js`'s existing completion flow for any lesson opened via `?lessonId=`
— this was already correct; the only fix here was making `totalLessons` count
published lessons instead of all lessons, so the unit progress bar can't show
100% while a draft is still sitting unfinished.

## 8. Games supported

Reused the existing `GamesEngine` (`js/games-engine.js`) unchanged, per the explicit
instruction not to duplicate a game engine. Whatever that engine actually renders as
playable continues to be exactly what shows in a lesson's Games section — nothing
here was reclassified as "playable" or "badge-only" without re-verifying against that
file, and no changes were made to it this phase.

## 9. Tests performed (static — see limitations)

I do not have a browser in this environment, so Tests A/B/C from the brief were
verified by **full data-flow tracing and static analysis**, not by clicking through
a live UI:

- Traced create → `saveContent()` → `localStorage` → `content-store.js` `load()` →
  `getPublishedLessons()` → `units.js` render → click → `lesson-engine.html?lessonId=`
  → `loadRealLessonIfPresent()` → mission render → completion → `Progress` +
  `Certificate` — every link in that chain was read end-to-end and confirmed
  consistent (including catching and fixing a regression I introduced myself: the
  new per-lesson list initially lost the `lesson1.html` special case).
- Ran a full-project syntax check on every `.js` file (`new Function(source)`),
  a brace-balance check on every `.css` file, a duplicate-`id` sweep across every
  `.html` file, and a broken-reference sweep (every `<script src>`/`<link href>`
  resolves to a real file on disk). All clean.
- **Not done:** an actual browser session clicking through Tests A/B/C exactly as
  written (login → create → refresh → publish → refresh → student view → complete →
  refresh). This requires a real browser + human or automated UI test, which I could
  not run here. Treat the workflow as *code-verified*, not *browser-verified*.

## 10. Mobile / button-growth requirement

Audited every CSS file for `transform: scale()` on hover/active/tap states. Findings:
ripple effects (`scale(2.6)`, intentionally decorative, contained by `overflow:hidden`),
a progress-dot indicator (`scale(1.35)`, cosmetic, not a touch target), and small
`scale(1.1)` hovers on already fixed-size icon buttons — none of these change an
element's box model (width/height/padding/border), so none cause layout growth.
`box-sizing: border-box` is already global. The new `.unit-lesson-row` elements were
built with a fixed `min-height`, explicit `box-sizing: border-box`, and only
`translateX`/background-color feedback on hover/active — no scale at all. The
original reported bug (quiz-answer cards growing on click, fixed in an earlier
phase) was re-confirmed still fixed and was not reintroduced.

## 11. Known limitations (disclosed, not hidden)

- **`localStorage` is per-browser, not shared.** A lesson a teacher publishes on
  their laptop will not appear to a student on a different device/browser — there is
  no server. This is inherent to the "offline/static, no backend" requirement, not a
  bug; it should be communicated to real users as "this demo runs per-device."
- **Subject/unit cover-image uploads** (`subjectIconUpload`, `subjectBannerUpload`,
  `unitImageUpload`) still only produce a session-only preview (`URL.createObjectURL`)
  and were **not** wired to persist — only the lesson cover image (the one actually
  implicated in the disappearing-lesson bug) was fixed this phase. Applying the same
  `compressImageFile()` helper to those three inputs is a small, low-risk follow-up.
- **No per-teacher/per-student accounts across devices** — `teacherId`/`studentId`
  scoping from the suggested schema was not implemented, since the existing auth
  (`js/auth.js`) is a single local session, not multi-account. Every lesson is
  scoped to "this browser's teacher," matching the rest of the app's architecture.
- **Direct-link access to an unpublished lesson still works** (`?lessonId=` bypasses
  the publish filter) — intentional, since the student-facing *list* never links to
  a draft, and this lets a teacher preview their own draft via the same URL pattern
  used everywhere else. Flagged here in case a stricter interpretation is wanted.
- Tests were verified by static/code tracing, not a live browser session — see §9.
