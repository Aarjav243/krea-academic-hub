# Krea Academic Hub — Tasks

Built from [prd.md](prd.md) and [intent/intent.md](intent/intent.md). Work top to bottom; a phase starts only when the phase before it is ticked off.

**How each task is done**
- 🧪 = write the failing test first, watch it fail, then write the code that makes it pass.
- A task is ticked only after the tests, the type-check (`npm run typecheck`) and the linter (`npm run lint`) pass, and the output has been read.
- Rule references (A7.2, G8.5, …) point to sections of prd.md.

---

## Phase 0 — Project setup

- [x] **0.1** Create a git repo. Add `.gitignore` covering `node_modules`, `.next`, `*.db`, `storage/`, `*.mp4` and `recording-frames/`. Make sure the screen recording is never tracked.
- [x] **0.2** Scaffold Next.js (App Router, TypeScript, Tailwind, ESLint). Add scripts: `dev`, `build`, `start`, `typecheck`, `lint`, `test`, `test:e2e`, `seed`, `demo`. *(`seed` script comes with 1.15.)*
- [x] **0.3** Install and configure Vitest, with one sample test that passes.
- [x] **0.4** Install and configure Playwright, with one smoke test that opens `/login`. *(Opens `/` for now; switch to `/login` in 1.6.)*
- [x] **0.5** Set up Prisma with SQLite (`prisma/dev.db`). Use no SQLite-only features, so the switch to Postgres later is easy.
- [x] **0.6** Build `npm run demo`: create the DB if missing → seed if empty → start on port 3000. **Done when:** a fresh clone plus `npm install && npm run demo` opens the login page. *(Creates DB and starts; seed step and login page land in Phase 1.)*
- [x] **0.7** Add a `README.md` explaining how to run it on the laptop.

## Phase 1 — Base: data model, login, Canvas shell, seed

### Data model
- [x] **1.1** Write the Prisma schema for people and structure: User, SiteRole (admin/hod + discipline), Discipline, Program (major/minor/concentration), StudentProfile (roll no, batch, degree length, programs), Term, Course, CourseProgramTag (R/E), Prerequisite, Section, Enrollment (role: student/ta/teacher), TimetableSlot.
- [x] **1.2** Write the schema for Canvas content: Module, ModuleItem, Page, AssignmentGroup, Assignment, AssignmentOverride, Submission, SubmissionAttempt, SubmissionComment, GradeEntry (append-only), Rubric, RubricCriterion, RubricAssessment, Quiz, QuizQuestion, QuestionBank, QuizAttempt, Discussion, DiscussionEntry, Announcement, File, Folder, CalendarEvent, Conversation, Message, Notification, Group.
- [x] **1.3** Write the schema for ERP and exam data: ClassSession, BiometricPunch, AttendanceEntry (append-only), LeaveRequest, LeaveApproval, AttendanceMarksRule, FinalGradeEntry (append-only, with Trajectory), RegistrationWindow, OverloadUse, FeedbackForm, FeedbackResponse (**no user id**), FeedbackSubmitted (user + form only), ChangeLog, DemoSettings (demo clock).
- [x] **1.4** 🧪 Test that the append-only tables (GradeEntry, AttendanceEntry, FinalGradeEntry, enrolment changes) have no delete or update path: a Prisma client extension throws, and the test proves it.

### Login and permissions
- [x] **1.5** 🧪 Session helper: sign in with email + password (bcrypt), a signed httpOnly cookie, sign out.
- [x] **1.6** Demo login page: five one-click role buttons, an email/password form, a "Reset demo data" link and a clear "Demo — not the real Krea login" note.
- [x] **1.7** 🧪 Permission helper `can(user, action, target)` covering every row of prd.md section 5. Include tests for "student cannot read another student's grades/attendance" and "HOD cannot open another discipline".
- [x] **1.8** *(Mechanism and guard test in place; only public actions exist so far, every new loader must call authorize().)* Apply `can()` inside every server action and data loader. Add a lint rule or test that fails if a loader skips it.

### Canvas shell
- [x] **1.9** *(InstUI 11.7 works with Next 16 / React 19: build passes, renders styled, no console errors. Theme in `src/lib/theme.ts`; Lato bundled locally. Use it only in `"use client"` files.)* Install Instructure UI (InstUI) and prove it renders in our Next.js 16 / React 19 app (one Button on a page, build passes). Theme it: Krea blue rail `#2B5A9A`, Canvas fonts. **If it fails:** fall back to Tailwind design tokens (colours, fonts, spacing, radii) copied from the Canvas new UI, and note why in prd.md.
- [x] **1.10** Global left rail (icons plus labels, active white tile, tooltips, collapse), with Account, Courses and Help trays sliding out. Done. Rail has Account, Dashboard, Courses, Help (Calendar, Inbox, History come with their pages). Trays open beside the rail. Sign out lives in the Account tray.
- [x] **1.11** Course layout: breadcrumb bar, course menu with the term label, right sidebar slot. Teachers see an eye-slash on menu items hidden from students. Done. Course pages are `/courses/[id]/...`; one placeholder page serves every tab until the real ones are built. Menu hide/order comes from `Section.navHidden` / `navOrder`.
- [x] **1.12** Shared components: Button, Table (sortable), Tray, Modal, Tabs, Select, Toggle, Pill/Chip, Toast, Spinner, Empty state, Pagination, Kebab menu, DatePicker, token field ("Assign To"). Done. `src/components/ui.tsx` is the one import for server pages. See `/styleguide`. Date picker is Canvas's own date and time input with the calendar popup; "Assign To" is the Canvas-style multi-select.
- [x] **1.13** Rich text editor (TipTap) styled like the Canvas RCE: menubar, toolbar, word count, HTML view. Done. `RichTextEditor` (menubar, toolbar, word count, HTML view). Link and image open Canvas-style windows (image: upload from computer or URL).
- [x] **1.14** Accessibility toggles (high contrast, dyslexia font) that work site-wide. Done. High contrast and dyslexia font are in the Account tray, kept in a cookie, and apply on every page.

### Seed
- [x] **1.15** *(Own seeded random numbers and hand-written name lists; faker is not installed yet, add it when text content needs it. Code in `src/seed/`.)* Name lists and a fixed-seed generator. The seed builds disciplines, programs, HODs, the admin, about 120 professors, about 40 TAs and about 1000 students with rolls `SIASUG<year>-<nnn>`.
- [x] **1.16** *(11 terms: AY 2023-24 to next term. 228 courses, about 1900 sections, 1020 students, about 23,000 enrolments. Loads are 12–16 credits, or up to 18 with an overload record. 30 students retake a course; grades and attendance come in later phases.)* Seed terms (past, current T1/4/7/10 6Jul26–18Sep26, next) and courses (KCCS 3 cr, discipline courses 4 cr, cross-listed codes, R/E tags, prerequisites), sections and enrolments. Every student has a valid load. The five demo accounts from prd.md section 3 exist.
- [x] **1.17** *(Slots for every section in every term, not only the current one. About 1% of student class pairs still clash.)* Seed the timetable slots for every current section, with realistic rooms (Data Science Lab, NAB-2A, JSW-2E, …).
- [x] **1.18** *(`getToday()` in `src/lib/demo-clock.ts`; admin page at `/admin/demo`.)* Demo clock (DemoSettings, default Wed 26 Aug 2026) and an admin page to change it.
- [x] **1.19** *(Copies the snapshot table by table in one transaction, about 0.1 s. Login page link is public; the admin button is admin only.)* "Reset demo data": admin button and login-page link. It copies a saved, seeded snapshot over the live DB. The full seed runs only if the snapshot is missing. **Done when:** reset then log in works, and a reset takes 10 s or less.

## Phase 2 — The pitch story (prd.md section 12)

### Rules engine (pure functions, all 🧪)
- [x] **2.1** 🧪 Session generation from timetable slots and term dates up to demo today (A7.1).
- [x] **2.2** 🧪 Attendance status resolution: manual beats biometric, latest manual wins, punch window, default Absent (A7.2).
- [x] **2.3** 🧪 Leave status from approvals (all professors + admin → Approved; any reject → Rejected), and leave turning Absent into Leave for the covered sessions (A7.3).
- [x] **2.4** 🧪 Attendance %, "—" when there are no sessions, and rounding (A7.4). Eligibility below 75 (A7.5).
- [x] **2.5** 🧪 Attendance marks: none / all-or-nothing / per-class with cap, where Leave counts as present (A7.6).
- [x] **2.6** 🧪 Grade points table in config, TGPA, CGPA with retake exclusion, and credits earned (G8.1–G8.7). Include a test case built from the recording's pattern (for example a 12-credit KCCS term).
- [x] **2.7** 🧪 Credit tracker buckets: done / in progress / needed, 3-year vs 4-year, double major, minor, concentration, core, free electives, no double counting — first program wins (section 9).

### Seed for the story
- [x] **2.8** Seed full detail for **every** term, current and past, for every student: biometric punches, manual fixes, leave requests in each state, assignments, submissions and grades, final grades plus Trajectory, and a few E + retake cases. Make it as random as possible: each student has their own attendance pattern (about 60–100%, with weekly dips) and a grade spread, and course difficulty varies. Current term: about 5% of students below 75% in at least one course. 🧪 A check that the data isn't uniform (for example, the spread of attendance % and grades across students is wide). *(Done: `src/seed/detail.ts`, tests in `detail.test.ts` and `seed.test.ts`. First full seed about 1.5 min; reset under 10 s. Re-seed `prisma/dev.db` with `npm run demo` to see it.)*

### Screens needed by the story

*Planned order (owner OK'd): **A** 2.16, 2.24, 2.23 → **B** 2.17, 2.18, 2.19 → **C** 2.20, 2.21, 2.22 → **D** 2.9–2.15, 2.25 → 2.26. Short plan and OK before each batch.*
- [x] **2.9** Dashboard, new widget view: Course work (Due/Missing/Submitted counts + list), Announcements, Course grades, People, plus the To-Do sidebar. Also the card view with a "Switch to old dashboard view" toggle.
- [x] **2.10** Courses tray and the All Courses page (favourites, current/past/future, R/E suffixes in names).
- [x] **2.11** Course home (syllabus or chosen home) with the right sidebar (Course Status, To-Do, View Course Stream/Calendar/Notifications, mini calendar).
- [x] **2.12** Assignments index (teacher: groups, weights, + Assignment; student: Show by date/type, See Details).
- [x] **2.13** Assignment edit page with every field from professor-notes V4, including the Manage Assign To tray, Save & Publish and Notify.
- [x] **2.14** Assignment student page: Start Assignment, text/URL/file/media submissions, confetti, New Attempt, attempt dropdown, similarity badge (fake), and the feedback panel.
- [x] **2.15** SpeedGrader: student picker, submission preview (with a DocViewer-style toolbar), grade box, rubric, comments with emoji/file/media, options (sort, hide names), and grade history.
- [x] **2.16** Course Attendance page (teacher): pick a session, a roster with status chips (Present/Absent/Leave) and a source tag (Biometric/Manual), a one-click change plus a reason. It writes AttendanceEntry and ChangeLog.
- [x] **2.17** Attendance section (student): course cards with sessions / present / absent / % bar and an eligibility badge; the course overview with Schedule, Attendance Report (enhanced table: chips, source, device, punch time, running %, filters, export), Result and Feedback.
- [x] **2.18** "My Absence": the student applies for leave (dates, reason, file) and sees its status per course. The approval queue lets the professor approve for their courses and admin approve for all. Status updates follow rule 2.3.
- [x] **2.19** Gradebook "Attendance" column, auto-calculated from the course's attendance-marks rule, plus the rule setting in course Settings.
- [x] **2.20** Final Grades page (professor/TA/admin): roster, letter grade, Trajectory, eligibility warning, Submit. It writes FinalGradeEntry and ChangeLog. Done at `/courses/[id]/final-grades` (link on the Grades tab). No "submitted" flag is stored: Submit saves the changed rows, students see them at once, and a change to an existing grade needs a reason.
- [x] **2.21** Grades & Credits mark list (done at `/grades-credits`, student only): an info card (roll, name, email, CGPA, specialisation), a per-term table with the TGPA band, a total band, the "Retaken" label, a TGPA/CGPA trend chart, term and type filters, and the handbook note.
- [x] **2.22** Credit tracker page (done at `/grades-credits/tracker`): progress bars per bucket, lists of done / in-progress / required-not-taken courses, and the handbook note.
- [x] **2.23** Reports (teacher/HOD/admin, scoped by `can()`): students below 75% with course/discipline/section filters and CSV export. Attendance summary per course.
- [x] **2.24** Change log page: filters by person, course, record type and date. Shows old → new and the reason.
- [x] **2.25** In-site notifications (bell/Inbox badge) for: new assignment, graded, leave decision, final grade posted and feedback reminders.
- [x] **2.26** 🧪 Playwright: the demo story from prd.md section 12, steps 1–7 (`e2e/story.spec.ts`). It runs twice, each time after a reset, and both runs pass. Step 8 ("every other screen opens") waits for Phases 3–5 and is covered by the crawl test in 7.2.

**Phase 2 done = pitch-ready.**

## Phase 3 — The rest of Canvas

- [x] **3.1** Modules: add, edit, lock and require; add item (all types); text headers; indent; drag to reorder; publish dropdown; duplicate / move / send to / copy to; Collapse All; View Progress. File item: the professor uploads PDF, PPT, Word, video or any other file (lecture slides, notes, recordings); Google Docs go in as a link; raise the upload size limit for videos (today it is 10 MB).
- [x] **3.2** Pages: index table, create/edit with the RCE, who-can-edit, publish-at, Use as Front Page, Choose Home Page modal.
- [x] **3.3** Announcements: list (unread dots, avatars, reply pills, search, Mark All as Read), new announcement (post to sections, available from/until, options), show on course home.
- [x] **3.4** Discussions: edit (anonymous off/partial/full, must-reply-first, graded, liking, peer review, Assign To), topic view (search, filter, sort, split screen, expand threads), replies with media, report modal, topic ⋮ menu.
- [x] **3.5** Classic Quizzes: edit (type, options, restrictions), Questions tab (12 types, groups, banks), preview, take, results, moderate.
- [x] **3.6** New Quizzes: Build / Settings / Reports / Moderate / Exports; all 13 question types including Stimulus and Hot Spot; Item Banks tray; results; SpeedGrader Regrade + Fudge Points.
- [x] **3.7** Rubrics: old editor, new rubrics list and builder, attaching to an assignment or discussion.
- [x] **3.8** Full gradebook: filters, status colours and settings modal, group weights, import/export CSV, Individual Gradebook view, Gradebook History.
- [x] **3.9** Student Grades page: Arrange By, Score Details box plot, feedback slide-over, What-If scores, Print Grades, "Calculate based only on graded" toggle. Match the real Canvas rows (owner's screenshot): columns Name, Due, Submitted, Status, Score; the group name in small text under each title; a comment-count badge and a rubric icon at the end of a row; a greyed row for old items; a course picker above the table.
- [x] **3.10** People: roster (Everyone/Groups tabs, search, role filter, sections), groups.
- [x] **3.11** Files: the new Files page (table, sort, search, select, download), PDF preview with pdf.js, other-file preview overlay, user Files with quota.
- [x] **3.12** Syllabus page: body, Course Summary table, Jump to Today, mini calendar.
- [x] **3.13** Course Settings: Course Details (all fields), Sections + Cross-List modal, Navigation drag-to-hide, Apps (demo tiles), Feature Options, course status publish, Export/Import/Copy course content.
- [x] **3.14** Student View mode (magenta bar, Reset Student, Leave Student View).
- [x] **3.15** Calendar: month/week/agenda, class sessions and assignments as events, event popover, create-event modal, a CALENDARS list with colours, the Undated section and a calendar feed link.
- [x] **3.16** Inbox: conversations list, compose to a course/person, reply, attachments.
- [x] **3.17** Account: Notifications settings table, Profile (pronouns, bio, links), Settings, Shared Content (preview/import/remove), QR login (fake), Global Announcements, History.
- [x] **3.18** Dashboard card-view extras: card colour / nickname / move, publish button on unpublished cards, Published/Unpublished sections for teachers.
- [x] **3.19** Outcomes page (basic list + create) and the course stream / notifications pages linked from the sidebar.

## Phase 4 — The rest of the ERP

- [x] **4.1** Timetable: the student's week, the professor's classes, and a day view like the OneERP home calendar with "N classes" and room/time/faculty cards.
- [x] **4.2** 🧪 Registration rules: 16-credit limit, overload up to 20 at most twice per degree, seat limit inside a transaction, prerequisites, add/drop 14-day window, no retaking without an E (R10.1–R10.6).
- [x] **4.3** Registration screen: the next-term course catalogue (filters by discipline and R/E for my programs, seats left, prerequisites met/unmet), a cart with a live credit count and overload warning, register/drop, and clear error messages.
- [x] **4.4** Admin: registration window settings, plus enrolment changes after add/drop (logged).
- [x] **4.5** 🧪 Feedback anonymity: a response row has no user id; the "submitted" table can't be joined to answers; results are hidden under 3 responses; the professor can see results only after final grades are submitted.
- [x] **4.6** Feedback form for students (optional, reminders), and results pages for professor / HOD / admin (averages, charts, shuffled comments).

## Phase 5 — Extra course tools (demo versions)

- [x] **5.1** Collaborations: list, create (title, members), open a fake shared doc.
- [x] **5.2** Notebook: personal course notes with the RCE, saved per student.
- [x] **5.3** Chat: a course chat room with messages stored in the DB (no real-time server needed; refresh or poll).
- [x] **5.4** Google Drive (demo): a fake Drive file list linked to the course; "attach from Drive" in submissions.
- [x] **5.5** Studio: record webcam/screen in the browser (MediaRecorder), save locally, use it as SpeedGrader feedback and in the RCE media button.
- [x] **5.6** BigBlueButton (demo): list of scheduled live classes, a fake "join" room page with participant list and recordings list.

## Phase 6 — Admin & HOD area

- [x] **6.1** Users: search, add/remove students, professors and TAs; enrol them in courses/sections (HOD: own discipline only).
- [x] **6.2** Courses: create (code, title, credits, discipline, R/E tags, prerequisites, seat limits, sections); HOD limited to their own discipline.
- [x] **6.3** Terms and disciplines: create/edit (admin only). A term can be renamed and moved (not past a held class); a discipline can be renamed (its code stays).
- [x] **6.4** Admin can edit any grade or attendance record through the same logged paths.
- [x] **6.5** Admin overview dashboard: counts, below-75% totals by discipline, pending leave, grades submitted vs pending per section.

## Phase 7 — Polish and final checks

- [x] **7.1** Put the Canvas look side by side with the reference frames (Playwright screenshots at the recording's window size), fix differences in spacing, fonts and colours, and get the owner's OK on each main screen. (Also done per screen as each one is built.) Owner OK'd on 2026-10-05 (`shots/phase7/`); the rail label fix was the one change.
- [x] **7.2** Every screen loads with seed data; no empty or "coming soon" pages (automated crawl test over all routes for each role). `e2e/crawl.spec.ts`, all 5 roles clean; an unknown course tab is now a 404, not a placeholder.
- [x] **7.3** Phone width (390 px) check: no horizontal page scroll and the rail collapses. `PHONE=1` crawl clean for all roles; Menu button test in `e2e/shell.spec.ts`.
- [~] **7.4** Performance: every page loads in under 1.5 s with the full seed; add indexes where needed. `PERF=1` crawl: all pages under 1.5 s except `/admin` and `/admin/reports` (about 2 s, whole-school counts). Known limit; caching can come later if the owner wants.
- [x] **7.5** Offline check: run with the network off, and the demo story still passes. The crawl fails on any request outside localhost; none for any role. Story passes.
- [x] **7.6** "Verify against official handbook" note present on the grade scale, GPA and credit screens (grades-credits, tracker, registration, final grades).
- [x] **7.7** Final run: reset → full demo story (automated) → full test suite → build. All green. (2026-10-05: build ok; story 2/2; Vitest 435/435; tsc and eslint clean; Playwright 74/76 in the full run, the 2 misses (laptop slept; one networkidle timeout) pass alone, 5/5.)

## Phase 9 — Gaps found after Phase 7 (2026-10-06, plan OK'd by the owner)

Ticked only after its tests pass and the output is read.

### Batch A — pitch
- [x] **9.1** Teacher files in content: a "Document" button in the editor uploads PPT/Word/PDF/any file to course Files and puts a link in the text (assignments first; same editor for pages, announcements, discussions). 🧪 a student of the course can open it, a student of another course cannot. *(2026-10-06: `e2e/documents.spec.ts` seen red, then green. Button on assignment, page, announcement, discussion, syllabus and quiz-instruction editors.)*
- [x] **9.2** 🧪 Locked module: a page, assignment, quiz or discussion inside a locked module stays locked from a direct link (reuse `lockedItemIds`). *(2026-10-06: `contentLocked` in `src/lib/modules-data.ts`, test seen red then green; a student is sent back to Modules by `loadPage`, `loadAssignment`, `loadQuiz`, `loadTake`, `loadDiscussion`, and `submitWork`, `startAttempt`, `postEntry` refuse. Staff are not held back. Checked live: Meera opening `/courses/1351/pages/reading-4` lands on Modules; the professor opens it.)*
- [x] **9.3** Downloadable transcript at `/grades-credits/transcript` (print layout; "download" = browser Save as PDF). Done: server page reusing `loadGradesCredits`, plain table, `PrintButton` (window.print), "Transcript" button on Grades & Credits; e2e: student opens it, professor gets no page.
- [x] **9.4** Optional hand-typed "Participation" column in the gradebook (same logged grade path). *(2026-10-06: "Add Participation" button in the gradebook; `addParticipation` in `src/lib/gradebook-data.ts` makes one published assignment with `submissionTypes "none"` in its own group (weight 0); marks go through `saveGrade`. `myWork` hides it from students' to-do until graded. Test seen red then green; `e2e/participation.spec.ts`.)*
- [x] **9.5** "Not eligible" warning when staff enter a score in the gradebook for a student below 75%. *(2026-10-07: `loadCourseGrades` staff rows carry `eligible`; `GradebookView` shows "Not eligible" under the name and a red warning in the grade window. `e2e/gradebook-eligibility.spec.ts`.)*
- [x] **9.6** Clean-up: delete the stray `undefined/` folder and `e2e/zz-gc.spec.ts`, `e2e/zz-shots.spec.ts`. *(2026-10-07: deleted; the folder held 2 stray screenshots; `tsc` clean after `next typegen`.)*

### Batch B — admin and ERP
- [x] **9.7** `/admin/disciplines` page. *(2026-10-07: Disciplines moved out of Terms into its own tab; `AdminDisciplines` in `AdminTerms.tsx`; `admin.spec` updated.)*
- [x] **9.8** `/admin/feedback`: create forms, set when they open, see results. *(2026-10-07: new action `feedback.manage` (admin only); `createForm` and `setOpens` in `feedback-data.ts`, both logged; `e2e/admin-feedback.spec.ts`.)*
- [x] **9.9** Seed one "Full" section so the seat limit shows. *(2026-10-07: `src/seed/registration.ts`: the first DATA section of the next term has 3 seats and 3 other students; test in `seed.test.ts`, row check in `registration.spec.ts`.)*
- [x] **9.10** `/admin` and `/admin/reports` under 1.5 s. *(2026-10-07: no cache. `/admin` was loading leave states twice; it now reuses the ones from `loadBelow75WithLeave`. Production build: `/admin` 1.05 s, `/admin/reports` 1.03 s in the `PERF=1` crawl, first hit 1.4 s. Left: 400k punch rows are the rest of the cost.)*

### Batch C — Canvas gaps
- [x] **9.11** Discussions: attachments on posts, mark-as-read, topic ⋮ menu. *(2026-10-07: new table `DiscussionEntryRead`; `unreadEntryIds`, `setEntriesRead`, `canOpenDiscussionFile` in `discussions-data.ts` (tests seen red first); a post's file must be the poster's own upload in this course (before, any file id was accepted); `loadFile` lets course members open it; list shows "N unread"; ⋮ menu holds Mark All as Read, Pin, Close, Publish, Edit, Delete; `e2e/discussion-extras.spec.ts`.)*
- [x] **9.12** Gradebook "Resubmitted" and "Dropped" filters. Resubmitted: status filter and colour (e2e/gradebook-resubmitted.spec.ts). Dropped: an optional "ignore the lowest N scores" setting per assignment group in Gradebook Settings (default 0 = off, logged in the change history); the course total, the teacher's Dropped filter and a Dropped badge on the student's Grades page all follow it (e2e/gradebook-dropped.spec.ts).
- [x] **9.13** Inbox: delete and mark-unread. Both are on the open conversation. Delete hides it for that person only (messages stay for the others; a new reply brings it back, unread). Mark as unread closes the conversation so it is not read again at once. Also fixed: the list kept a stale unread dot after opening. Tests: inbox-data.test.ts (+1), e2e/inbox-extras.spec.ts.
- [x] **9.14** Calendar: hourly week grid. *(2026-10-07: `layoutDay` in `src/lib/calendar.ts` (minutes from midnight, 30-minute minimum, overlapping items share the width; test seen red first); `CalendarView` week view is a grid 08:00–18:00, stretched for earlier or later items, 56 px per hour; due dates show as 30-minute blocks at their time. `e2e/calendar-week.spec.ts`; `calendar-inbox` still 4 of 4. Screenshot `shots/calendar-week.png`.)*
- [x] **9.15** Export/Copy course also carries assignments and quizzes. *(Done 2026-10-07: 2 new tests in `course-settings-data.test.ts` seen red first; also run on a copy of the seeded DB for 41 sections, counts match. Plan, owner OK'd 2026-10-07: all in `course-settings-data.ts` (`exportContent`/`importContent`; `copyCourse` follows). Export file (still `version: 1`) gains `assignments`, `quizzes` (with questions) and `banks` (with questions). Import uses `saveAssignment`, `saveQuiz`, `saveQuestion`, `saveBank`. Owner choices: (a) assignments and quizzes come in unpublished with no due dates; (b) item banks are copied so "group" questions work (their bank id is re-pointed). Module items of type assignment and quiz are linked by title, like pages. Not carried: grades, submissions, attempts, rubrics, discussions, files. Old export files without these lists still import. Test first in `course-settings-data.test.ts`.)*
- [x] **9.16** Big files stream (Range support). *(2026-10-07: `parseRange` in `src/lib/files.ts` (test seen red first); `loadFile` returns path and size, not bytes; `/files/[id]` streams from disk, answers 206/416 and sends `Accept-Ranges`; several ranges in one header get the whole file. `e2e/file-range.spec.ts`; `documents.spec.ts` still passes.)*

- [x] **9.18** Modern dashboard and dark mode. *(2026-10-08: dashboard rebuilt after the owner's screen recording, same functions. "Hello, <name>!" with Dashboard / Courses tabs (Courses = the old card view); Course work with course and status filters and summary counts; Announcements with Unread/Read/All, author, preview, mark-read tick and pages; Course grades as cards with a hide-grade eye, links and next due; People with course and role filters; a right column with Streak and To Do (Day/Week, ring, tabs, + Add Task = a personal calendar event). Streak is `streakDays` in `src/lib/streak.ts` (test seen red first). `markAnnouncementReadAction` reuses `markRead`. Dark mode: a switch in the Account tray, kept in the `krea_a11y` cookie, whole site; `kreaDark` swaps the Canvas colour palette (InstUI's own dark theme does not reach our v11_6 parts). Specs home, cards and story pass. Not copied from the video: real names, IgniteAI, Google Sync. Follow-up the same day: the message button opens the Inbox with the person filled in (`?to=`); personal tasks can be ticked done (`CalendarEvent.doneAt`, test red first; the ring and the Done tab count them); missing work always sits under "Overdue" at the top of To Do; dark-aware `not-found.tsx`; a throwaway dark sweep of about 33 screens fixed 6 low-contrast spots. Vitest 455/455, tsc and eslint clean, home, cards and story specs pass.)*
### Batch D — before going online
- [x] **9.17** Look at `npm audit` findings; `turbopackIgnore` for the `src/seed/insert.ts` build warning. *(2026-10-07: `npm audit fix` fixed `source-map-js`. 9 left, none reachable at runtime: `braces`/`fast-glob` come from `eslint-config-next` (lint only); `deepmerge-ts` and `mysql2` come from the `prisma` CLI (dev dependency; we use SQLite, MySQL is never loaded). The only fix is `--force`, which downgrades prisma to 6 and eslint-config-next to 14: not done. `/*turbopackIgnore: true*/` added to the `readFileSync` in `seedVersion`; the build prints no warning now. Build, `tsc`, eslint clean; Vitest 451/451.)*

**Accepted, not built (owner may move any back):** live co-typing, BBB video and recording playback, Drive upload, Studio trim/captions, quiz IP filter, bulk import of people, giving HOD/admin roles, discussion podcast feed and split screen.

## Later — Online version (after 7.7)

- [ ] **8.1** Switch Prisma to Postgres (Neon) and files to Vercel Blob; keep SQLite for the laptop.
- [ ] **8.2** Deploy to Vercel (account aarjav243), seed, and run the demo story against the online link.
