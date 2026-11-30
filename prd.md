# Krea Academic Hub — Product Requirements (PRD)

**Source of truth for *what* and *why*:** [intent/intent.md](intent/intent.md). This PRD turns it into things a builder can check. If the two disagree, intent.md wins and this file gets fixed.

**Status:** Draft 1 · 2026-09-29 · Laptop version first, online (Vercel) later.

Labels used below:
- **ASSUMED** — our guess; the owner did not object.
- **VERIFY** — must show "Verify against official handbook" in the product.
- **NEW DECISION** — decided while writing this PRD; not yet seen by the owner.

---

## 1. Goal

A working pitch that shows Krea University one Canvas-looking website that replaces Canvas, OneERP (attendance part) and Krea Exam for SIAS. The website uses only made-up data.

**It succeeds when** the 8-step demo story (section 12) runs live, start to finish, on the laptop with no internet, and every other screen works with real-looking data.

## 2. Non-goals

- Connecting to any real Krea system or importing real data.
- Fee management, Careers & Global Pathways, IgniteAI Search.
- Real email, SMS or push notifications.
- Real biometric hardware, real Google Drive, real BigBlueButton or real video hosting. These are simulated.
- Schools other than SIAS.
- Handling production load. It is a pitch, but it must still enforce who-can-see-what correctly (section 5) and must clean user-typed HTML (section 4, Rich text).

## 3. Users and demo accounts

| Role | Scope | Demo account (made-up) |
|---|---|---|
| Student | own courses, own records only | Meera Iyer · SIASUG2024-117 · Data Science major, Economics minor, 4-year |
| Professor | courses they teach | Dr. Arjun Menon · Data Science |
| TA | sections they assist | Kavya Nair |
| HOD | own discipline | Prof. Sunita Rao · HOD Data Science |
| Admin | all of SIAS | Rahul Verma · SIAS Office of Academic Administration |

(Owner approved. All names are invented.) Every other seeded user can also log in with email and password. The password is the same for all demo users and is shown on the login page.

## 4. Tech decisions

| Area | Choice | Why |
|---|---|---|
| App | Next.js (App Router) + TypeScript + React | One codebase for pages and server logic; deploys to Vercel later with no rewrite |
| Styling | **Instructure UI (InstUI)**, the open-source kit Canvas itself is built with, themed in Krea blue. Tailwind only for page layout glue. **Fallback:** if InstUI does not work with our Next.js/React versions, Tailwind with Canvas design tokens in one theme file | Real Canvas buttons, tables, trays and fonts, not copies (owner's choice, 2026-09-30) |
| Database | Prisma ORM. **SQLite file** on the laptop; **Postgres** (e.g. Neon) online later | Laptop needs no server; Prisma lets us switch provider. No SQLite-only features. |
| Login | Own cookie session (signed, httpOnly), bcrypt passwords | No outside service; works offline |
| Rich text | TipTap editor (Canvas RCE look-alike). **One shared cleaner** (`src/lib/sanitize.ts`) strips scripts, event handlers and unsafe links; every screen that shows user HTML passes it through the cleaner when it is shown (so old data is covered too). **Document button** (added 2026-10-06): a teacher uploads a file (PPT, Word, PDF, …) into course Files and a link is put in the text; only people who can see the course can open it | Pages, assignments, discussions, announcements, quizzes. Added 2026-10-03 so no screen shows raw HTML |
| Charts | Recharts | Grade trends, attendance, reports |
| File preview | pdf.js | Canvas-style PDF preview |
| Files | Stored in `storage/` on the laptop (later: Vercel Blob) | Offline |
| Unit tests | Vitest | All rules (section 7–10) are pure functions, tested first |
| End-to-end tests | Playwright | Demo story (section 12) plus key flows |
| Fake data | @faker-js/faker with a fixed seed, plus hand-written Indian name lists | Same data every reset |
| Start command | `npm run demo`: creates the DB if missing, seeds it and starts the site at http://localhost:3000 | One command |

**Demo clock (owner approved):** The site uses a "today" date that admin can change. By default it is a date in week 8 of the current trimester (Wed 26 Aug 2026). The term is "live" there, attendance so far exists, and next-term registration can be open. The real date today (29 Sep 2026) falls after that trimester ended, so using the real date would show a finished term.

**Live updates:** after any change (grade, attendance, leave), every affected page shows the new value on its next load or refresh. The demo story does not need push updates; server actions revalidate the affected pages.

## 5. Permissions (must be enforced on the server, not just hidden in the UI)

| Action | Student | TA | Professor | HOD | Admin |
|---|---|---|---|---|---|
| See course content | enrolled | assisted sections | taught | own discipline (read) | all |
| Submit work | ✓ own | – | – | – | – |
| Create/edit assignments, pages, modules, quizzes, discussions, announcements | – | ✓ | ✓ | – | ✓ |
| Grade / SpeedGrader | – | ✓ | ✓ | – | ✓ (logged) |
| Mark/change attendance | – | ✓ | ✓ | – | ✓ (logged) |
| Set attendance-marks rule | – | – | ✓ | – | ✓ |
| Submit/change final letter grade + Trajectory | – | ✓ | ✓ | – | ✓ (logged) |
| Approve/reject medical leave | – | – | ✓ (their courses) | – | ✓ |
| Apply for leave, register, give feedback | ✓ | – | – | – | – |
| See another student's grades/attendance | **never** | own sections | own courses | own discipline | all |
| Enrol people into courses/sections | – | – | – | own discipline | all |
| Create courses, set credits | – | – | – | own discipline | all |
| Create terms, disciplines | – | – | – | – | ✓ |
| Reports (below 75%, etc.) | – | own sections | own courses | own discipline | all |
| Change log | – | – | own courses | own discipline | all |
| Feedback results (combined, no names) | – | – | own course, after final grades | own discipline | all |
| Reset demo data, demo clock | – | – | – | – | ✓ (also on login page) |

A user can hold different roles in different courses (for example, a PhD student who is a TA in one course). Course roles come from enrolments. HOD and Admin are site-wide roles.

## 6. Information architecture

**Left rail (Canvas new UI, Krea blue `#2B5A9A`):** Account · Dashboard · Courses · Calendar · Inbox · History · **Attendance** · **Grades & Credits** · Help. HOD and Admin also get **Admin**.

**Route map (Canvas-style URLs where Canvas has them):**

| Area | Routes |
|---|---|
| Auth | `/login` |
| Global | `/` (dashboard), `/courses`, `/calendar`, `/conversations`, `/history`, `/profile`, `/profile/settings`, `/profile/communication`, `/files`, `/shared`, `/account_notifications` |
| Course | `/courses/[id]` (home), `/announcements`, `/assignments`, `/assignments/[a]`, `/assignments/[a]/edit`, `/assignments/syllabus`, `/discussion_topics`, `/discussion_topics/[d]`, `/grades`, `/gradebook`, `/gradebook/speed_grader`, `/users`, `/groups`, `/files`, `/modules`, `/pages`, `/pages/[slug]`, `/quizzes`, `/quizzes/[q]`, `/rubrics`, `/outcomes`, `/attendance`, `/collaborations`, `/notebook`, `/chat`, `/google_drive`, `/studio`, `/bigbluebutton`, `/settings` |
| Attendance | `/attendance` (my courses cards), `/attendance/[section]` (course overview: Schedule · Attendance Report · Result · Feedback), `/timetable`, `/leave`, `/registration`, `/feedback` |
| Grades & Credits | `/grades-credits` (mark list), `/grades-credits/tracker`, `/grades-credits/transcript` |
| Admin/HOD | `/admin` (overview), `/admin/users`, `/admin/courses`, `/admin/terms`, `/admin/disciplines`, `/admin/leave`, `/admin/reports`, `/admin/change-log`, `/admin/feedback`, `/admin/demo` |

## 7. Attendance rules

**A7.1 Sessions.** Each section has weekly timetable slots (day, start, end, room). A *class session* is one slot on one date inside the term. Only sessions on or before the demo "today" count.

**A7.2 Sources and precedence.** Each student × session has a list of attendance entries. Entries are only ever added, never edited or deleted. The current status is worked out like this:
1. If there is any **manual** entry (by professor, TA or admin), the latest manual entry wins.
2. Otherwise, a **biometric** punch between 15 minutes before the start and the end of the session means Present.
3. Otherwise the student is Absent.

The professor's (manual) record always beats the biometric one.

**A7.3 Medical leave.** A student applies with a date range, a reason and an optional document. The leave is **Approved** only when the admin approves and the professor of **each** affected course approves. Any rejection means **Rejected**. Until then it is **Pending**. (Owner approved: approval is per course, so a professor approves only for their own course.) For the sessions it covers, approved leave turns Absent into **Leave**. Leave counts as present for the 75% rule and for attendance marks. Manual Present stays Present.

**A7.4 Percentage.** `attendance % = (Present + Leave) / sessions held so far × 100`, rounded to 1 decimal place. If no sessions have been held yet, show "—".

**A7.5 Eligibility.** If attendance % is below 75, show **"Not eligible for final exam"** everywhere the course appears for that student and for staff. Staff also see a warning when entering an end-term score or a final grade for that student.

**A7.6 Attendance marks rule (per course, set by professor):**
- `none`
- `all_or_nothing(marks X, threshold Y%)`: X if % ≥ Y, else 0
- `per_class(marks Z per session, cap M)`: min(Z × (Present + Leave), M)

The result appears as a read-only gradebook column "Attendance" and updates when attendance changes. A separate, hand-entered "Participation" column is optional.

**A7.7 Change log.** Every manual entry records who, when, old status, new status and an optional reason.

## 8. Grades rules

**G8.1 Grade points (VERIFY):** A+ 10 · A 9.6 · A- 9.2 · B+ 8.8 · B 8.4 · B- 8.0 · C+ 7.6 · C 7.2 · C- 6.8 · D 6.4 (ASSUMED) · E 0 (fail). The table lives in one config file so it can be fixed in one place.

**G8.2 Final grade.** Professor, TA or admin sets the letter grade and the Trajectory for each student in a section, then submits. There is no approval step. The student sees it immediately. Every set or change is logged. Grades are never deleted: a new value is added as a new row.

**G8.3 Trajectory:** Outstanding · Excellent · Proficient · Developing · Needs Improvement (last two ASSUMED). It is independent of the letter.

**G8.4 TGPA (VERIFY):** `Σ(points × credits) / Σ(credits)` over that term's graded courses. It includes E attempts (0 points). Rounded to 2 decimal places.

**G8.5 CGPA (VERIFY):** the same formula over all terms. **A course failed (E) and later retaken is left out**, and the latest attempt counts instead. (ASSUMED: an E not yet retaken still counts as 0.)

**G8.6 Retake display:** the failed attempt stays on the mark list, labelled "Retaken", with a link to the new attempt.

**G8.7 Credits earned:** the sum of credits for courses with a passing grade (D or above). E earns 0.

## 9. Credit tracker rules (VERIFY)

| Requirement | 3-year | 4-year |
|---|---|---|
| Total | 120 | 160 |
| Major | 60 | 80 |
| Double major | 96 (48 + 48) | 128 (64 + 64) |
| Minor | 24 | 32 |
| Concentration | 16 | 16 |
| Core (KCCS, 12 × 3 cr) | 36 | 36 |

- Each student has a degree length (3 or 4 years), one or two majors, an optional minor and an optional concentration.
- Each course has credits and, for each program it belongs to, a tag **R** (Required) or **E** (Elective). The name suffix (for example `(R|E)`) is built from these tags.
- A course counts toward a program if it is tagged for that program. If it could count for two of the student's programs, it goes to the first program in the student's list only. **No double counting**: one course counts in one place (owner confirmed 2026-09-29; still VERIFY). A course that counts toward no program is a free elective.
- For each bucket the tracker shows **done** (passed), **in progress** (enrolled this term) and **still needed**, plus the required courses that haven't been taken yet.

## 10. Term registration rules

- **R10.1** The limit is 16 credits per trimester. A student may go **above 16, up to 20** ("overload") in at most **2 trimesters across the whole degree** (ASSUMED). Registering beyond 20 is blocked. A third overload is blocked.
- **R10.2** Each section has a seat limit and closes when full. The seat count is checked inside a database transaction so two students can't take the last seat.
- **R10.3** Prerequisites: a course can list courses that must have been passed (D or above) first. If they aren't, registration is blocked with a clear message.
- **R10.4** Registration for the next term is open in a window set by admin. After the term starts, add/drop is allowed only during the **first 14 days**. After that, only admin can change enrolment (logged).
- **R10.5** There is no approval step. A successful registration creates the enrolment straight away.
- **R10.6** The same course can't be taken twice unless the earlier attempt was an E (retake).

## 11. Feedback rules

- One form per section per term, with standard questions (1–5 ratings plus comments). (ASSUMED question list: clarity, organisation, engagement, fairness of assessment, overall, comments.)
- **Anonymity is built into the data:** answers are stored **without** the student's ID. A separate table records only "student X has submitted for section Y" so reminders stop. The two tables are never linked.
- Filling the form is optional and never blocks grades. Students who haven't submitted get in-site reminders.
- Results are combined only (averages, counts and comments in random order). A professor sees them only after final grades for that section are submitted. HOD sees their discipline; admin sees everything. Results are hidden if fewer than 3 responses (ASSUMED, to protect anonymity).

## 12. The demo story (the acceptance test for "done")

This runs as an automated Playwright test **and** can be done by hand.

1. **Professor** logs in (one click) → opens DATA202 → creates assignment "Assignment 3" (10 pts, file upload, due in 3 days) → Save & Publish. Opens Attendance for today's session → changes one student's biometric Absent to Present with the reason "Biometric failed".
2. **Student** logs in → Dashboard "Course work" and DATA202 Assignments show "Assignment 3". DATA202 attendance % is the same in Courses › Attendance and in the Attendance section. The student submits a file → confetti → Submitted. Then they apply for medical leave covering one earlier absence.
3. **Professor** → To-Do "Grade Assignment 3" → SpeedGrader → enters 9/10 plus a comment → the student's grade shows 9/10. The professor approves the leave for DATA202.
4. **Admin** approves the same leave → the student's DATA202 % goes up by one session's worth.
5. **Admin** → Reports → "Students below 75%" (filterable by course, discipline and section) → Change log shows step 1's fix: professor name, time, Absent → Present, reason.
6. **Professor or TA** → Final Grades for DATA202 section A → sets the student's grade to A and Trajectory to Excellent → Submit. The student's Grades & Credits shows the new grade, the new TGPA and CGPA, and the credit tracker "done" goes up by 4.
7. **HOD (Data Science)** sees reports for Data Science courses only. Opening an Economics course or report is refused.
8. Every screen listed in [tasks.md](tasks.md) Phase 3–5 loads with seeded data. None is empty or a "coming soon" placeholder.

The story must work after pressing **Reset demo data**, and must work twice in a row after a reset.

## 13. Seed data

- **Disciplines (18):** Data Science, Economics, Computer Science, Mathematics, Physics, Chemistry, Biological Sciences, Environmental Studies, Psychology, Sociology & Anthropology, Politics & International Relations, History, Philosophy, Literature & Creative Writing, Business Studies, Arts & Performance, Earth Sciences, Global Studies. (Owner approved; the list is illustrative and can be swapped for the real one.) Each has an HOD.
- **People:** about 1000 students across batches 2023-27, 2024-28, 2025-29 and 2026-30 (roll `SIASUG<year>-<nnn>`), about 120 professors, about 40 TAs and 1 admin. Names come from made-up Indian first-name and last-name lists. Emails use a fake domain: `firstname.lastname@demo.krea-hub.test`.
- **Terms:** past trimesters back to AY 2023-24, the current one "SIAS AY 2026-27 - Trimester 1 / 4 / 7 / 10 /PhD (6Jul26-18Sep26)", and the next one, for registration.
- **Courses:** about 12 KCCS core courses (3 cr) plus about 8–12 courses per discipline (4 cr). Real-looking codes (`DATA202`, `ECON204`, cross-listed `DATA206|COMP213(B)`), R/E tags, prerequisites, and 1–3 sections each, where a section code is like `DATA202_SIASUG 2024-28_T7_A`.
- **Current term (full detail):** timetable, sessions up to the demo date, biometric punches (about 85% attend normally, about 5% of students below 75% in at least one course), a few manual fixes, pending, approved and rejected leave requests, assignments with submissions, grades and comments, quizzes, discussions, modules, pages, files, announcements, calendar events, inbox threads, and extra-tool demo content.
- **Past terms (full detail, owner's choice):** the same detail as the current term for **every** student: timetable, day-by-day attendance with biometric punches and manual fixes, leave requests, assignments, submissions and grades, final grades plus Trajectory. A few students have an E followed by a retake.
- **As random as possible:** every student gets their own pattern. Attendance varies from about 60% to 100% (with dips in some weeks), grades spread from E to A+ and differ by course and term, some students are late or miss work, and some courses are harder. Avoid anything that looks uniform or copied.
- The random numbers use a fixed seed, so every reset gives the **same** random-looking data and the demo story always has the same people to show.
- Reset copies a saved, already-seeded database file (a snapshot), so it takes seconds. The full seed runs only when the snapshot is missing or the seed code changes.

## 14. Non-functional requirements

- **Look:** matches the Canvas new UI in the reference recording (spacing, fonts, colours, breadcrumbs, trays, tables, buttons). The Attendance and Grades & Credits pages use the same look with the enhancements listed in intent.md section 5. **Checked by:** a Playwright screenshot of each screen at the recording's window size, compared side by side with a frame from the recording (frames stay in a private scratch folder, never in the repo); then the owner OKs each screen.
- **Speed:** every page loads in under 1.5 s on the laptop with the full seed.
- **Offline:** no network calls at runtime. Fonts and icons are bundled locally.
- **Accessibility:** keyboard reachable, visible focus, labelled form fields, and the high-contrast, dyslexia-font and dark-mode toggles work (dark mode added 2026-10-08).
- **Responsive:** designed for 1280–1920 px wide screens. At 390 px (phone), there is no horizontal page scroll and the rail collapses to a menu.
- **Privacy:** the reference recording and any frames never go into the repo (`.gitignore`). No real names anywhere.
- **Audit:** grade, attendance, final-grade and enrolment tables are append-only. A test checks that no code path deletes them.
- **Handbook notes:** every screen showing the grade scale, GPA or credit requirements shows a small "Verify against official handbook" note.

## 15. Later: online version

- Switch the Prisma provider to Postgres (Neon free tier) and file storage to Vercel Blob. Deploy to Vercel under the owner's account. Seed the same way. The Reset button works online too.
- It is out of scope until the laptop version passes section 12.

## 16. Open questions (do not block the build)

The open questions are listed in intent.md section 15. All NEW DECISION items from draft 1 were approved by the owner on 2026-09-30 (past terms changed to full, random detail).
