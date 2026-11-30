# Code review fixes

Review of the whole codebase (OCR v1.13.1, delegation mode). 366 files to review, 364 read, 2 skipped (see the end).
Checks before the review: `tsc` clean, `eslint` clean, `vitest` 455 of 455 pass. Playwright (e2e) was not run.

**H1, H2 and H3 are fixed (2026-10-19, tests first), including H2 step 3 (demo logins hidden unless `DEMO_MODE=1`) and the repair of old quiz attempts (`npm run rescore-quizzes`). M1 to M8 are fixed (2026-10-20, tests first where they touch data); M9 is accepted as a known trade-off; M10 was tried and reverted (see its note). The LOW list is done (2026-10-20), except the items marked SKIPPED under it.** See the "DONE" note under each item for what was really done and what was left out. Each fix below says where, what, and how to check it.

How to use this file: do one fix at a time. Items marked **test first** touch grades, login or saved data, so write one failing test, then the fix.

**LOW list: DONE (2026-10-20).** Tests first for grades, leave, quiz URLs, shared items, announcements, proxy and restore (each seen failing, then passing). Notes by item:
- **Grades:** a score above the assignment's points is refused (`saveGrade`); the check-then-write is now inside one transaction, so two saves at the same moment give one row. `decideLeave` got the same fix (SQLite lets many NULL rows through a unique index, so the check is in code). `SiteRole`: nothing in the app creates it except the seed, so nothing to guard.
- **Quiz and modules:** `hot_spot` needs an http(s) address or an in-site path; `deleteItem`/`deleteModule` also remove `SharedItem` rows; `loadQuizEditor` no longer runs a query per attempt; announcements, their log rows and notices are saved in one transaction.
- **SKIPPED, feedback answer order:** the answers are already shuffled in `summarize`; the raw database order is the existing `ponytail:` note in `src/lib/feedback.ts`.
- **Proxy:** matcher is `login(?:/|$)` (`src/proxy.test.ts`). **Storage:** one `STORAGE_DIR` (`src/lib/storage-dir.ts`, env var `STORAGE_DIR` to move it). `files/[id]/route.ts` already had `filename*=` (H3). `restoreSnapshot` copies columns by name and puts the sample files back.
- **Screens:** `DiscussionView` checks the text before uploading. Download helper `src/lib/download.ts` (used by 4 screens) waits 10 s before revoking. Busy flags now reset through `.finally(...)` in 20 forms; `TakeQuiz` cannot hand in twice (a ref) and clears its redirect timer; `NoticesView` and `AllCourses` show an error and put things back; `SpeedGrader` has a separate comment flag, a stricter Fudge check and a confirm for full credit; `PdfPreview` destroys the document and catches `getPage`; `MyGradesView`, `AttendanceRoster`, `RubricForm` (stable keys), `QuizAttemptView`, `BanksTray`, `RegistrationView`, `TrackerView`, `StudioView` fixed as listed.
- **AdminCourses:** a HOD with no disciplines posts an empty discipline and the server already refuses it (`course.create` needs `hodOfTarget`). Admin pages: `loadTerms`, `loadFeedbackAdmin` and `loadDemoToday` all call `authorize`.
- **SKIPPED:** the `!important` in `globals.css` (the review says fine for now), and the git commit (not asked).
- **Build and seed:** `@tiptap/core` added to `package.json`; empty-pool guards in `plan.ts` and `registration.ts`; `discussions.ts` uses the real id.

---

## HIGH — fix before this goes online

### H1. Quiz "multiple answers" gives too many points (test first) — DONE
- **Where:** `src/lib/quizzes.ts:73-74` (`fraction()`, case `multiple_answers`). Called from `markQuestion` at line 106, which does `f * q.points` with no cap.
- **Bug:** repeated picks are counted. Picks `[0,0,0,0]` with correct `[0]` gives fraction 4, so 4x the points.
- **Fix:** count each pick once, and cap the result at 1.
  ```ts
  const picked: number[] = [...new Set(Array.isArray(answer) ? answer : [])];
  ```
  Also change line 106 to `Math.min(1, f)` so no question type can ever pay more than its points.
- **Test first:** in the quizzes test file, add a case: answer `[0,0,0,0]`, correct `[0]`, 1 point. Expect 1, not 4. Also add `[0,0,1]` where 1 is wrong. Expect 0.
- **Callers to check:** `markQuestion` and `scoreAttempt` (same file), then `src/data/quizzes.ts` and any regrade code that re-marks old attempts. Old attempts already saved with extra points: FIXED 2026-10-19 by `rescoreFinishedAttempts` (`src/lib/quizzes-data.ts`), run with `npm run rescore-quizzes`. It re-marks finished attempts, adds a new grade row and a ChangeLog row for each change (history is kept). It gave `changed: 0` on the demo DB; run it once on any real DB.

### H2. Fallback session secret + public shared password — DONE (all 3 steps; step 3 done 2026-10-19: `/login` is a server page that passes the demo accounts and password to `LoginForm` only when `DEMO_MODE=1`; `demoLoginAction` and the login-page reset refuse otherwise. Still open: with the flag off, seeded users still accept the shared `krea-demo` password, and admin-created users get it too)
- **Where:** `src/lib/session.ts:8` falls back to `"krea-demo-secret-not-for-production"` when `SESSION_SECRET` is not set. The login page shows the demo accounts and `DEMO_PASSWORD`.
- **Bug:** if the app is hosted without `SESSION_SECRET`, anyone who reads the code can sign a cookie for any user id, including Admin.
- **Fix:**
  1. In `sessionSecret()`, when `NODE_ENV === "production"` and the variable is missing, throw an error instead of using the default.
  2. Set `SESSION_SECRET` (long random value) in the host settings and in `.env` for local use. Never commit it.
  3. Before real use: remove the demo accounts and password from the login page (or hide them behind a `DEMO` flag).
- **Test first:** a test that calls `sessionSecret()` with `NODE_ENV=production` and no variable, and expects an error.

### H3. Uploaded files can run scripts inside the site — DONE
- **Where:**
  - `src/lib/storage.ts:17` saves the file type the browser claims (`file.type`).
  - `src/app/(app)/files/[id]/route.ts:10` serves it inline with that type, with no `X-Content-Type-Options: nosniff` and no CSP.
  - `src/components/FilesView.tsx:176` and `src/components/SpeedGrader.tsx:297` use `<iframe>` with no `sandbox`.
- **Bug:** a student can upload an HTML file, and when a teacher previews it, the script runs on the site's own address (can act as the teacher).
- **Fix (do all three):**
  1. In `files/[id]/route.ts`, add headers: `X-Content-Type-Options: nosniff` and `Content-Security-Policy: sandbox`.
  2. Serve only a short list of safe types inline (PDF, PNG, JPEG, GIF, WebP, MP4, MP3, plain text). Anything else (especially `text/html`, `image/svg+xml`) gets `Content-Disposition: attachment`.
  3. Add `sandbox` to both iframes (for PDFs use `sandbox=""`; if the preview breaks, switch to the PDF viewer already in the app).
- **Also:** in `storage.ts`, do not trust `file.type`. Pick the type from the file name ending against the same safe list, and fall back to `application/octet-stream`.
- **Test first:** a route test: an uploaded `.html` file must come back with `attachment` and `nosniff`.

---

## MEDIUM

### M1. Public reset button wipes all data — DONE
- **Done 2026-10-19/20:** `resetDemoFromLoginAction` and the admin `resetDemoAction` refuse, and the login-page Reset button is hidden, unless `DEMO_MODE=1`. `wipeAll`, `seedDatabase` and `restoreSnapshot` (`src/seed/insert.ts`) throw without `DEMO_MODE=1`. `npm run demo` and `npm run seed` load `.env` (`--env-file-if-exists`), where `DEMO_MODE=1` lives. Tests: `src/actions/demo-mode.test.ts`, `src/seed/demo-guard.test.ts`, `src/seed/seed.test.ts` sets the flag.
- **Where:** `src/actions/demo.ts:32-35` (`resetDemoFromLoginAction`, no `authorize`) calls `reset()` → `resetDemo()`. `src/seed/insert.ts:48-55` (`wipeAll`) runs raw `DELETE FROM` on every table with foreign keys off. `npm run demo` can do the same.
- **Fix:** remove the public action and the Reset button on the login page, or allow it only when `process.env.DEMO_MODE === "1"`. Keep the admin version (`resetDemoAction`, which uses `authorize`).

### M2. Course import accepts any link type, and can stop half-done — DONE (not one transaction)
- **Where:** `src/lib/course-settings-data.ts:171` (`importContent`): `url: i.type === "link" ? String(i.url ?? "") : null`.
- **Bug:** a `javascript:` link can be imported. The same check exists in `src/lib/modules-data.ts:130-132` (`/^https?:\/\/\S+$/i`) but not here. The import also has no transaction.
- **Fix:** reuse the same http/https check. Wrap all the creates in one `db.$transaction`.

### M3. Copied quizzes keep their old links — DONE
- **Done 2026-10-20:** `cloneRef` gives a copied quiz its own (unpublished) assignment. Copied into another course, its item banks are copied too (once each), so the copy never reads the old course. In the same course the bank stays shared. Test: `modules-data.test.ts`. (Original text below.)
- **Where:** `src/lib/modules-data.ts:174` (`cloneRef`), used at lines 204 and 220.
- **Bug:** a copied quiz keeps `assignmentId` and `bankId` of the original, so the copy points at the original's assignment and question bank.
- **Fix:** when copying a quiz, make a new assignment (or set the id to null) and copy or unlink the bank. Decide which you want; I suggest a new assignment and keeping the same bank link read-only.
- **Test first:** copy a module with a quiz; check the copy's `assignmentId` is not the original's.

### M4. Sessions — DONE except `sessionVersion`
- **Where:** `src/lib/auth.ts:11-17` (cookie has `httpOnly`, `sameSite:"lax"`, no `secure`). No login rate limit (`src/actions/auth.ts`). Cookies cannot be revoked.
- **Fix:**
  1. `secure: process.env.NODE_ENV === "production"` on the cookie.
  2. Rate-limit the login action (for example 5 tries per email per 10 minutes, kept in a small table or in memory).
  3. For revoking: add a `sessionVersion` number on the user, put it in the signed token, bump it on password change or "sign out everywhere".
- **Also (low):** in `src/actions/auth.ts`, run the password check even when the email is not found, so timing does not show if an email exists.

### M5. Size limits — DONE except the body limit
- **Done 2026-10-20:** `src/lib/text-limits.ts` (`checkLength`: titles 200, bodies 2,000,000 letters; the body cap is large because small pictures live inside the text). Called in pages, announcements (+ replies), assignments, discussions (+ posts, edits), quizzes and the syllabus. The editor refuses pictures over 1 MB. **Not done:** `next.config.ts` still allows 210mb bodies, because 200 MB course files go through server actions; lower it only if you lower `MAX_COURSE_FILE`.
- **Where:** `next.config.ts:6` (`proxyClientMaxBodySize` and `bodySizeLimit` both 210mb). No length limit on text fields. `RichTextEditor` accepts image data URIs with no size cap.
- **Fix:** lower the body limit to what you really need (for example 25mb), and enforce the bigger upload limit in `saveUpload`. Add max lengths on titles (200) and bodies (50,000) in the data layer. In the editor, reject images over about 1 MB or upload them as files.

### M6. Spreadsheet formulas in CSV exports — DONE
- **Where:** `src/lib/gradebook.ts:63-64` and `src/lib/attendance-view.ts:36-37` (`toCsv`). Used by `src/data/gradebook.ts:124`, `src/data/quizzes.ts:218`, `ReportsView:43`, `AttendanceReport:28`.
- **Bug:** a name or answer starting with `=`, `+`, `-` or `@` runs as a formula in Excel.
- **Fix:** in the cell function, if the text starts with one of `= + - @ \t \r`, put a `'` in front. Do it once in a shared helper and use it in both files. Do not touch real numbers.
- **Test first:** `toCsv` with a cell `=1+1` returns `'=1+1`.

### M7. "Published" is checked in too few places — DONE
- **Done 2026-10-20:** `openModuleItem`, `loadFile` (module, Files page, Studio paths) and the calendar feed/page now leave out an unpublished course for students (Student View still works). Test: `src/data/published-course.test.ts`. Discussion-post attachments are still checked by membership only.
- **Where:** enforced only in the course layout and `loadCourse`.
- **Fix:** also check it in the file route, the module item route and the calendar feed, so a hidden course's files and items cannot be opened by direct link. (Search for every loader that takes a `sectionId` without calling `loadCourse`.)

### M8. Final grades for any enrolled student — DONE (ACTIVE only; owner to confirm)
- **Where:** `src/lib/final-grade-data.ts:10-13` looks up enrollments by `role: "STUDENT"` only, with no check on enrollment status.
- **Needs your decision:** if dropped or withdrawn students should not get a final grade, add the status filter here. I did not confirm that the schema has such a status; check `prisma/schema.prisma` `Enrollment` first.

### M9. Opening a module item changes data on a GET — ACCEPTED
- **Decision 2026-10-20:** kept as a known trade-off. Links are already checked for http(s) (M2), the other targets are in-site paths, and the only change is marking an item viewed for the signed-in person. A page on another site could make a student's browser mark an item as viewed (low harm). Move it to a POST if "viewed" is ever used for grades.
- **Where:** `src/app/(app)/courses/[id]/modules/items/[item]/route.ts`. A GET records the view, then redirects to the stored URL.
- **Fix:** record the view from a POST or a server action, or accept it as a known trade-off and only redirect to `http(s)` or same-site paths (apply the scheme check from M2).

### M10. Table layout hurts screen readers — NOT DONE (reverted)
- **Tried 2026-10-20, reverted after 3 failed tries:** keeping `display:table` and letting the parent scroll (`main :has(> table)`, then `body :has(table) { min-width: 0 }`) made the phone crawl (`PHONE=1`, Student) show sideways scroll on `/registration`, `/grades-credits` and `/courses/<id>/grades`. The old `display:block` rule is back and that crawl passes. Next try: wrap each table in an `overflow-x-auto` div in the views (`RegistrationView.tsx`, `MyGradesView.tsx`, ...) instead of CSS only.
- **Where:** `src/app/globals.css:120` (`main table { display:block }` on phones).
- **Fix:** keep `display:table`, and put the table in a wrapper with `overflow-x:auto` instead.

---

## LOW

### Grades and data
- `src/lib/grading-data.ts:19` — `saveGrade` has no maximum score. Add `score > a.points` check (or ask for a reason when it is above the maximum). Two saves at the same time can both pass the "last score" check; wrap in a transaction.
- `prisma/schema.prisma:67` (`SiteRole @@unique([userId, kind, disciplineId])`) and `:829` (`LeaveApproval @@unique([leaveId, kind, sectionId])` — nullable columns. SQLite allows many rows with NULL, so the unique rule does not stop duplicates. Add a check in code, or use a non-null placeholder value.
- `src/lib/quizzes.ts:156` — `hot_spot` image URL has no scheme check on the server. Reuse the http/https check.
- `deleteItem` (modules) misses some references. List every table that points at a module item and clean them up.
- Announcements can be half-posted (post made, notices not). Put both in one transaction.
- Feedback answers: row order can show who answered. Sort by a random or neutral key.
- One query per attempt in the quiz results code. Fetch all attempts in one query.
- `src/proxy.ts:11` — the matcher skips any path that starts with `login` (for example `/login-anything`). Use `login(?:/|$)`.

### Files and storage
- `src/lib/storage.ts` / `src/seed/insert.ts` — the `storage` folder depends on where the app is started. Resolve it from a fixed base (`process.cwd()` at startup, or an env var).
- `files/[id]/route.ts:10` — `filename="${encodeURIComponent(name)}"` is not the correct form for non-English names. Use `filename*=UTF-8''${encodeURIComponent(name)}` as well.
- `DiscussionView` uploads the file before the post text is checked, leaving an orphan file when the post is rejected. Check the text first.
- `restoreSnapshot` does not bring back uploaded files, and it uses `INSERT … SELECT *`, which depends on column order. Name the columns.

### Screens and forms
- Forms without `try/finally` around the busy flag: the button stays stuck if the action throws. Wrap the call.
- `TakeQuiz` — the timer-end submit can fire twice, and the redirect timeout after autosave is never cleared.
- `NoticesView` — optimistic update with no rollback on error.
- `SpeedGrader` — Fudge Points check is only `isNaN`; regrade "full credit" has no confirm; one busy flag is shared by every button.
- `SettingsView`, `GradebookView`, `ReportsView:48` — `URL.revokeObjectURL` runs right after `click()`. Wait a moment (`setTimeout`) so the download starts.
- `StudioView` — the preview URL is never revoked.
- `PdfPreview` — no `destroy()` on unmount, and a failing `getPage` is not caught.
- `MyGradesView` — `Map.groupBy` needs a new browser. Use a small loop.
- `AttendanceRoster` — `sessionId!` can be null. Guard it.
- `RubricForm` — list keys use the index. Use a stable id.
- `QuizAttemptView` — `let n` changed during render. Compute it with `reduce`/`map`.
- `BanksTray:80` — clears the title when saving fails. Keep the text on error.
- `RegistrationView:100` — `slice(indexOf+3)` breaks when the text is not found. Check for `-1`.
- `AllCourses` — errors from the favorite toggle are ignored. Show a message and undo.
- `TrackerView` — `valueMax` has no guard (0 or missing).
- `AdminCourses` — a HOD with no disciplines posts `disc=""` as core. The server must reject it (check `src/lib/` admin course code).
- Admin pages hard-code `who="admin"` (disciplines, terms, feedback). Confirm each loader calls `authorize`. `src/app/(app)/admin/demo/page.tsx` has no check in the page; its actions do use `authorize`.
- `src/app/globals.css` — `html[data-dyslexia] body *` uses `!important`; fine for now, but it will fight any later style.

### Build, seed and housekeeping
- `@tiptap/core` is imported in `videoNode.ts` but not listed in `package.json`. Add it with the same version as the other TipTap packages.
- Seed crashes on empty pools: `src/seed/plan.ts` `weighted()` and `src/seed/registration.ts` `section.id` when nothing matches. Add a guard with a clear error.
- `src/seed/discussions.ts:54` — `out.entries.length` used as `parentId` is fragile. Use the real id.
- No git commits yet. Commit the work (after the fixes above) so changes can be undone.

---

## Retracted
- ".mp4 not ignored" was wrong. `.gitignore` has `*.mp4`.

## Not reviewed
- `src/app/page.tsx` — staged then deleted, so there is nothing to read.
- `public/pdf.worker.min.mjs` — vendored, minified; its version matches the installed `pdfjs-dist`.
- 171 files OCR left out: 112 tests, 43 binary, 16 unsupported types.
- Playwright (`e2e/`) was not run.

## Suggested order
1. H1, H2, H3 (each with its test first).
2. M1, M2, M6, M4.
3. M3, M5, M7, M8 (needs your decision), M9, M10.
4. The low list, in any order.
