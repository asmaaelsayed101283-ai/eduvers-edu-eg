# EduVerse — Teacher Dashboard Upgrade Notes

Scope of this pass: **Teacher Dashboard only.** No design tokens, colors,
layout system, EduBot, gamification, certificate, or virtual lab were
touched — every new piece of UI reuses the dashboard's existing classes
(`.td-card`, `.td-field`, `.td-form-grid`, `.td-emoji-picker`, `.td-swatch`,
`.btn`, `.has-ripple`, etc.) so it looks native to the product, not bolted on.

## What already existed (kept as-is)
- Teacher Login (`#teacherLoginView`) and session gating via `Auth`.
- Dashboard Home with live stats + recent-activity feed.
- Full **Subject** CRUD (add/edit/delete), icon + color picker.
- Full **Unit** CRUD (add/edit/delete), scoped to a subject.
- Basic **Lesson** CRUD (add/edit/delete), scoped to a unit.
- Mission settings panel and Game toggle panel (per lesson).
- Upload dropzone UI, toast notifications, modal system, ripple effects.

## What was added this pass

### 1. Teacher Profile
- New sidebar item **"👤 الملف الشخصي"** and a new panel with: avatar
  (emoji picker), full name, email, subject/specialty, school, and a
  short bio.
- Saved to its own `localStorage` key (`eduverse:teacher-profile`),
  independent from curriculum content.
- The dashboard topbar (every panel) now shows the *real* saved name +
  avatar instead of a static placeholder, and auto-seeds itself from the
  login form the first time a teacher signs in.

### 2. Every Lesson field the brief requested
The Lesson editor (`+ إضافة درس` / ✏️ edit) now includes, all dynamically
stored and editable — **no HTML editing required for any of this**:

| Field | How it's edited |
|---|---|
| Lesson title | text input |
| Description | textarea |
| Objectives | repeatable list (add/remove rows) |
| Lesson image | file picker → saved as a data URL (persists across reloads) |
| Video | URL field |
| PDF | URL field |
| PowerPoint | URL field |
| Audio | URL field |
| Vocabulary | repeatable term/definition pairs |
| Homework | textarea |
| Quiz | repeatable question rows — 4 options each, pick the correct one, optional explanation (same shape as the real lesson engine's quiz blocks) |
| Educational Game | checkbox picker reusing the same 7 game types as the existing Game Settings panel (kept in sync) |
| Challenge | textarea |
| Summary | textarea |

The Lesson modal automatically opens wider for this richer form (a CSS
modifier class, `.td-modal__card--wide`) — the Subject/Unit modals are
completely unaffected and keep their original size.

### 3. Architecture / data notes
- Everything still lives in the single client-side content store
  (`js/teacher-dashboard.js`, mirrored to `localStorage` under
  `eduverse:teacher-content`) — same pattern as before, just a richer
  `lesson` shape.
- Video/PDF/PowerPoint/Audio are stored as **links**, not uploaded
  binaries — there's no backend/file server in this build (documented
  in the file already), so a real file-upload pipeline is future work;
  the image field is the one exception, stored as a data URL since a
  single cover image is small enough for localStorage.
- As before, this dashboard's output isn't yet wired into the live
  student pages (`units.html`, `lesson-engine.html`) — that's flagged
  in the file's own architecture note as a future phase, and this pass
  intentionally stayed inside "build the Teacher Dashboard" scope so
  nothing on the student-facing side was touched or risked.

## Verification performed
- `node --check` on every JS file: **0 syntax errors**.
- Brace-balance check on every CSS file: **0 mismatches**.
- Automated ID-reference audit (every `getElementById` call resolved
  against what's actually in the DOM/template at that point): **0
  missing references** in the new Lesson editor and Profile panel.
- HTML tag-balance check (`section`/`div`/`label`/`button`): all matched.
