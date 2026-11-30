# Krea Academic Hub — What We Are Building

Written from the interview with the project owner. Plain English. If something here is marked **ASSUMED**, it was my guess and the owner did not object. If it is marked **VERIFY AGAINST OFFICIAL HANDBOOK**, the real Krea rule may differ and the product must show that note on screen.

---

## 1. What it is, in one paragraph

Krea Academic Hub is one website that replaces three separate Krea systems for SIAS:

| Today at Krea | In Krea Academic Hub |
|---|---|
| Canvas (course material, assignments, grades per course, people) | **Courses** section |
| Krea OneERP (biometric attendance, timetable, leave, registration, feedback) | **Attendance** section (plus timetable, leave, registration, feedback) |
| Krea Exam (mark list, letter grades, TGPA, CGPA) | **Grades & Credits** section |

One login, one site. When a professor creates an assignment or changes attendance, every part of the site sees the change straight away. There is nothing to "sync" by hand.

## 2. Why it exists

It is a **pitch to Krea University**. It should feel as real as possible so the university can picture using it. It is not being connected to any real Krea system.

## 3. Who it is for

Only **SIAS** (School of Interwoven Arts and Sciences). About **1000 students**, **120 professors**, **18 disciplines** (the real number is 16–20).

There are five kinds of people who log in:

### Student
- Sees their own courses, assignments, files, modules, announcements, discussions, quizzes, calendar and inbox (like Canvas).
- Submits work.
- Sees **only their own** grades and attendance. Never anyone else's.
- Applies for medical leave.
- Registers for next trimester's courses.
- Fills course feedback forms (optional).
- Sees their mark list, TGPA, CGPA and credit tracker.

### Professor
- Everything a Canvas teacher can do (full list in section 6).
- Marks and changes attendance. **The professor's record wins over the biometric record.**
- Grades work (gradebook, SpeedGrader, rubrics).
- Sets how attendance turns into marks for their course (section 8).
- Picks a "Trajectory" word for each student (section 9).
- Submits final letter grades. No approval step. Students see them immediately.
- Approves or rejects medical leave (together with admin).
- Sees feedback results for their course: combined only, no names, and only after final grades are submitted.

### TA (teaching assistant)
- Can mark and change attendance.
- Can grade, create assignments, and post announcements.
- **Can submit and change final letter grades**, same as a professor.
- Every change is logged.

### HOD (head of a discipline)
- Manages who is in the courses and sections of **their own discipline**.
- Sees all courses, grades and attendance **for their own discipline only**, with reports (for example "students below 75%").
- Creates courses and sets credits for their own discipline.
- Sees feedback results for their own discipline.
- **Cannot** change grades or attendance. **Cannot** approve leave.

### Admin (SIAS Office of Academic Administration)
- Adds and removes students, professors and TAs, and places them into courses and sections.
- Creates courses, terms and disciplines, and sets credits.
- Approves or rejects medical leave (together with the professor).
- Sees everything across SIAS, with reports (for example "students below 75%").
- Can change any grade or attendance record. The change is logged.
- Views the change log.
- Sees all feedback results.

## 4. Things it must NEVER do

1. **Never connect to the real Krea Canvas, OneERP or Krea Exam, and never pull real student data.** All people, courses, grades and attendance are made up.
2. **Students never see other students' grades or attendance.** (Class statistics like mean, median and high/low score, as Canvas shows, are fine because they don't name anyone.)
3. **Never delete grade or attendance history.** Every change is saved as a new entry in a log: who changed it, when, old value, new value, and why (if given). Nothing is silently overwritten.
4. Never imitate the real Krea Google sign-in page. The login page is clearly a demo login page.
5. Never use the real names, emails, photos or IP addresses seen in the reference screen recording. The recording stays out of the product and out of any code folder that gets shared.
6. No fee management and no "Careers and Global Pathways" (left out on purpose).
7. No real emails, texts or push messages go out. All notifications stay inside the site.
8. **Formatted text typed by a user (pages, announcements, discussions, quizzes, messages, notes) can never carry hidden code.** It is cleaned before it is shown. (Decided 2026-10-03, so every new screen is safe before the site goes online.)
9. **A locked file or a file inside a locked module stays locked even for someone who types its direct link.**

## 5. How it looks

- It looks like **Canvas, new interface**: light white pages, blue left navigation rail in Krea blue (around `#2B5A9A`), white active tile, Canvas fonts, spacing, breadcrumbs, tables, buttons and trays.
- **Dark mode** (added 2026-10-08): a "Dark mode" switch in the Account tray turns the whole site dark, like Canvas's dark look in the owner's 2026-10-08 recording. Light stays the default. It is remembered in the same cookie as the accessibility switches.
- The reference was studied frame by frame (the owner's screen recording of Krea Canvas, OneERP and Krea Exam, and a 9-video Canvas teacher playlist). The teacher videos show the older dark Canvas look; we use the **new light look** for everything, and put the teacher features into it.
- The **Attendance** and **Grades & Credits** pages also use the Canvas look (not the dark purple OneERP look, not the old Krea Exam look), but with a **better layout and more useful features** than the originals: colour chips for Present / Absent / Leave, a "source" column (Biometric / Manual), running percentage, filters, charts of grades over time, and so on.
- To look exactly like Canvas, it is built with **Instructure UI**, the free kit Canvas itself uses, so the buttons, tables, trays and fonts are the real ones. If that kit does not work with our setup, we copy Canvas's exact colours and sizes by hand instead. Each screen is compared side by side with the recording, and the owner OKs it.
- It is built for **laptops first**. It must still work in a phone browser.

## 6. What the Courses section must do (the Canvas part)

"All of it." Everything seen in the student recording and in all 9 teacher videos. In short:

**Around the site**
- Left rail: Account, Dashboard, Courses, Calendar, Inbox, History, Help (plus Attendance and Grades & Credits, since they are part of this one site). Admin/HOD get their own admin area.
- Account tray: Notifications settings, Profile, Files, Settings, Shared Content, Global Announcements, accessibility toggles (high contrast, dyslexia-friendly font).
- Dashboard: course cards (colour, nickname, move, publish button for unpublished), the new widget dashboard (Course work, Announcements, Course grades, People), To-Do list sidebar. Since 2026-10-08 the widget dashboard follows the newer Canvas layout in the owner's recording, in a modern style: "Hello, name" with Dashboard / Courses tabs; Course work with course and status filters; Announcements with read filter, author, preview and mark-as-read; Course grades as cards (hide grade, gradebook and course links, next due); People with course and role filters; a sidebar with streak, To-Do by day or week with a progress ring, and "+ Add Task" (saved as a personal calendar event).
- All Courses page: favourites, current / past / future.
- Calendar: month / week / agenda, class sessions as events, assignments as events, create events.
- Inbox (messages between people inside the site).

**Inside a course**
- Course menu: Home, Announcements, Assignments, Discussions, Grades, People, Files, Syllabus, Modules, Pages, Quizzes, Rubrics, Outcomes, Attendance, Collaborations, Notebook, Chat, Google Drive, Studio, BigBlueButton, Settings. Professor can reorder and hide items.
- **Modules**: create, reorder, publish/unpublish, lock dates, requirements, text headers, indent, duplicate, move, send to, copy to.
- **Pages** with a rich text editor; choose a page as the course home page.
- **Assignments**: all Canvas options (points, group, display grade as, submission types, attempts, group assignment, peer review, anonymous grading, different due dates per section or student, notify on change). Students submit text, links, files, media, annotations. New Attempt. Similarity badge.
- **Teacher files in content**: a professor (or TA) can attach PPT, Word, PDF and other files to an **assignment** (and to pages, announcements and discussions) through a "Document" button in the editor, like Canvas. The file goes into the course Files and a link to it is put in the text. Students of that course can open it; nobody else can. (Modules already take any file upload.) Added 2026-10-06.
- **Assignment groups and weights.**
- **Discussions**: anonymous options, graded, must-reply-first, liking, peer review, split screen, replies with media, report a post.
- **Quizzes**: Classic Quizzes and New Quizzes, all question types, question banks, settings, preview, results, moderation.
- **Rubrics** (old and new style).
- **Gradebook**: filters, status colours (late, missing, excused, etc.), weights, import/export, individual view, grade history.
- **SpeedGrader**: grade, rubric, comments, emoji, media/Studio feedback, fudge points for quizzes, options.
- **Announcements**: post to chosen sections, delayed posting, comments on/off, show on course home.
- **People**: roster with sections and roles, groups.
- **Files**: new Files page, preview of PDFs and other files.
- **Syllabus** page with course summary.
- **Settings**: course details, sections, cross-listing, navigation, course status (publish), export, import, copy.
- **Student View** for professors.
- **Extra tools** (working demo versions with made-up content): Collaborations, Notebook, Chat, Google Drive, Studio (record video feedback), BigBlueButton (live classes). **Not included:** IgniteAI Search.

**Course names and codes** follow Krea's real pattern:
- Name: `DATA206|COMP213(B) - Data Management (4-Credits) (R|E)`
- Section code: `DATA202_SIASUG 2024-28_T7_A`
- `|` or `&` joins cross-listed course codes; `(B)` is the section.
- **R = Required, E = Elective.** Two tags like `(R|E)` mean the course counts as Required for one program and Elective for the other. The credit tracker uses these tags.

## 7. What the Attendance section must do (the OneERP part)

- **Simulated biometric** is the main source. A fake "biometric machine" records a punch when a student attends a class. About 85% of students attend normally; a few are made to fall below 75% so reports have something to show. (ASSUMED numbers.)
- Professors and TAs can mark attendance by hand, and can change any record. **Professor's record wins over biometric.** The change is logged.
- The same attendance shows in both places: the course's Attendance page in Courses, and the Attendance section (and it feeds into the gradebook — section 8).
- **Minimum 75% per course.** Below 75%, the student **cannot take the final exam** (shown clearly as "Not eligible for final exam").
- **Medical leave**: student applies ("My Absence"). It needs approval from **both** the professor and admin. Approved medical leave **does not count against** the 75% (treated as present).
- Per-course attendance report for students: date, time, status, venue, entry device and punch time, source (Biometric / Manual), with running %.
- Reports for professor / HOD / admin: who is below 75%, per course and across the school (HOD: own discipline only).
- **Timetable**: each section has fixed weekly slots (day, time, room). Students see their week; professors see their classes. Biometric punches match these slots. (ASSUMED.)
- **Term registration**:
  - Normal limit 16 credits per trimester.
  - A student may take 20 credits in a trimester only **twice** (ASSUMED: twice across the whole degree).
  - Each course has a seat limit and closes when full.
  - Prerequisites (must pass X before taking Y).
  - Add/drop only in the first 2 weeks of the trimester.
  - No approval step.
- **Course feedback forms**: end-of-term ratings and comments.
  - Fully anonymous. Nobody ever sees names.
  - Professor sees only combined results, and only after final grades are submitted.
  - HOD sees own discipline; admin sees all.
  - Optional — does **not** block grades. Sends reminders only.

## 8. Attendance marks (attendance counting toward the course grade)

Each professor chooses per course:
- **None** — attendance gives no marks.
- **All-or-nothing** — X marks if attendance is at least Y%. (Example: 10 marks for "Attendance & Participation" if attendance is above 75%.)
- **Per class** — Z marks for each class attended, up to a maximum. (Example: 0.5 marks per class.)

The attendance marks are **calculated automatically** from attendance records and show as a column in the gradebook, updating whenever attendance changes. A separate **Participation** score, if any, is typed in by the professor or TA. Approved medical leave counts as present. (Setting shape ASSUMED.)

## 9. What the Grades & Credits section must do (the Krea Exam part)

- **Mark list** per student: roll number (format `SIASUG2024-102`), name, email, CGPA, specialisation (major/minor filled in correctly), then each term's courses: code, name, letter grade, credits, **Trajectory**, and a term line "Term N Credits : X | TGPA : Y", ending with "Total Credits : X | CGPA : Y".
- **Trajectory** is a word the professor picks for each student in each course to describe overall progress. It is separate from the letter grade. Words: Outstanding / Excellent / Proficient / Developing / Needs Improvement. (Only the first three were seen; the last two are ASSUMED.)
- **Final letter grades** are submitted by the professor or TA. No approval step. Students see them straight away.
- **Grade points** — VERIFY AGAINST OFFICIAL HANDBOOK:
  A+ 10, A 9.6, A- 9.2, B+ 8.8, B 8.4, B- 8.0, C+ 7.6, C 7.2, C- 6.8, D (lowest pass, ASSUMED 6.4), E = fail (0).
- **TGPA** = credit-weighted average of grade points for one trimester. **CGPA** = credit-weighted average across all trimesters. (VERIFY AGAINST OFFICIAL HANDBOOK.)
- **E = fail**: the student must retake the course. The failed attempt stays visible, marked **"Retaken"**, and the new grade replaces it in the CGPA. (ASSUMED details.)
- Better than Krea Exam: TGPA/CGPA trend chart, filters by term and course type, downloadable transcript.

### Credit tracker — VERIFY AGAINST OFFICIAL HANDBOOK

| | 3-year degree | 4-year degree |
|---|---|---|
| Total credits to graduate | 120 | 160 |
| Major | 60 | 80 |
| Double major | 96 (48 + 48) | 128 (64 + 64) |
| Minor | 24 | 32 |
| Concentration | 16 | 16 |

- Core curriculum (KCCS) = 36 credits (12 courses × 3 credits).
- All other courses are 4 credits each.
- The tracker shows, for each student: done / in progress / still needed, for core, major (or double major), minor, concentration and electives, using the R/E tags to decide where each course counts.
- **No double counting:** a course counts toward only one program. If it could count for two (for example, a cross-listed course that fits both the major and the minor), it counts for the student's first program only. (Owner's choice; check with the university later.)

## 10. Terms and calendar

- Krea runs **trimesters**. The same calendar slot covers different year groups, for example:
  "SIAS AY 2026-27 - Trimester 1 / 4 / 7 / 10 /PhD (6Jul26-18Sep26)".
- The made-up data covers the current trimester plus **past trimesters**, so CGPA and the credit tracker have real-looking history.

## 11. Login

- A **demo login page** with one-click buttons: "Log in as Student", "Professor", "TA", "HOD", "Admin".
- Also a normal email + password form for anyone who wants to type.
- It must look clearly like a demo login, not the real Krea sign-in.

## 12. Made-up data

- Full scale: about 1000 students, 120 professors, 18 disciplines, realistic courses (modelled on real SIAS course names and codes), sections, TAs, HODs, timetable, attendance, assignments, submissions, grades and past trimesters.
- Every person's name is made up.
- A **"Reset demo data"** button puts everything back to the starting state, so every pitch starts clean.

## 13. How it will be shown

1. **Laptop version first**: it runs on the owner's laptop without internet, and they present from their screen.
2. **Online version later**: the same site hosted on Vercel (the owner's account: aarjav243) so anyone at the meeting can open a link on their laptop or phone. This needs a hosted database.
- No pitch deadline yet.
- Tech: my choice. One website with a small database that works the same on the laptop and online.

## 14. What "done" looks like

The pitch can show this story live, start to finish, with nothing broken:

1. **Professor** logs in, creates an assignment, and marks today's attendance, fixing one biometric entry.
2. **Student** logs in and sees the new assignment. Their attendance % has already updated in both Courses and Attendance. They submit the assignment and apply for medical leave.
3. **Professor** grades the submission in SpeedGrader and approves the leave.
4. **Admin** also approves the leave, and the student's % goes back up.
5. **Admin** opens the "students below 75%" report and the change log, which shows the professor's fix.
6. **Professor or TA** submits final letter grades. The student sees the grade, TGPA, CGPA and credit tracker update at once.
7. **HOD** sees reports for their discipline only.
8. **Every other screen** — discussions, quizzes, modules, pages, timetable, registration, feedback and the extra tools — opens and works with made-up data. Nothing is a blank placeholder.

On top of that, before calling any part done: automated tests pass, the build runs cleanly, and the laptop version starts with one command.

## 15. Open items to check later (not blockers)

- Official grade scale, grade points for C-/D, and whether E is the only fail grade.
- Official TGPA/CGPA rules and retake rules.
- Official credit requirements (section 9 table).
- Whether "20 credits twice" is per degree or per year.
- Full list of Trajectory words.

### Known demo simplifications (accepted for the pitch, listed in HANDOFF.md)

- Quiz: File Upload question takes a typed note; no IP filter; no "accept both answers" regrade; Hot Spot is set with an image address and percentage box; Fill-in-blanks, Dropdown, Matching and Categorization are edited as text rows.
- No scheduler: a delayed announcement sends no notification when it goes live.
- Discussions: peer review is stored only; Assign To, split screen, podcast feed are not built. Attachments, mark-as-read and the topic ⋮ menu are built (9.11).
- Gradebook: "Resubmitted" and "Dropped" filters are built; "drop lowest" is an optional per-group setting (off by default) that drops the lowest percent first and always keeps one score; a grade cannot be cleared, only changed.
