# Krea Academic Hub — Proposal to the Deans (intent)

Written from the interview with the project owner on 2026-12-06. Meeting with the deans: 2026-12-07. Plain English. The app itself is described in `intent.md`; this file is only about the proposal.

## What we are proposing

Replace three separate systems with one app, **Krea Academic Hub**:
- **Canvas** (bought from Instructure, used for everything course-related)
- **Krea OneERP** (built and maintained by Krea's own IT team; we replace only its academic parts)
- **Krea Exam** (grades; built and maintained by Krea's own IT team)

The two problems it solves:
1. A lot of money and effort goes into running three platforms.
2. One platform is easier for everyone. Today, attendance is recorded twice: the biometric scanner records it in OneERP, and professors keep their own attendance in Canvas.

## Who it is for

- **Readers of the deck:** deans of several Krea schools.
- **Schools covered:** SIAS and IFMR GSB. We say openly that the demo shows SIAS only, because we don't yet know how IFMR works; learning that is part of the plan.
- **Size:** about 1,700 students in total.

## The team

All 3rd year. No roles on the slide. Photos are in `intent/team/` (from the team website's About page).
- Aarjav Jain — Data Science + Economics double major
- Sunny Singh — Data Science major, Business minor
- Harish Senthilkumar — Data Science major, Economics minor

Part-time: 10–15 hours a week in term, 20–25 in breaks, less during exams.

## Decisions

- **Format:** a slide deck (to be saved as PDF). Owner asked for the slide content first.
- **Slides, in order:** 1 Problem, 2 Solution, 3 Demo, 4 What we need from Krea, 5 Phases, 6 Maintenance, 7 Payment, 8 Team, 9 Thank you. No cover slide.
- **Live demo** in the meeting, with screenshots as backup. Demo link: https://kreahub.indiasouthcentral.cloudapp.azure.com/ (hosted on Azure, India).
- **Support:** one SIAS professor has seen the demo and likes it. Do not name them: "A SIAS professor has reviewed the demo and supports it."
- **Scope:** only the academic parts of OneERP (attendance, timetable, leave, registration, feedback). Fees, hostel, HR and placements stay in OneERP.
- **Working with Krea IT:** flexible. We can build together with Krea IT or on our own.
- **Code ownership:** Krea owns the code. Our team may reuse it for other universities later.
- **Student data:** only Krea IT handles real student data. Our team works on fake data; Krea IT puts changes live.
- **Hosting:** on Krea's existing cloud (AWS or Google Cloud), managed by Krea IT.
- **Old records:** move what current students need (grades, CGPA, attendance). Old course files stay in Canvas as an archive, then Krea keeps a downloaded backup.
- **Training:** we teach Krea IT the codebase and train professors. The app looks and works like Canvas, so there is little to relearn.

### Phases (no timelines on the slide)

0. Understand the needs. Learn how to get the data (including biometrics) from Krea. Replace the fake data with real data.
1. Test with KCCS (first-year core courses every student takes). Fix security, design (UI/UX) and bugs with KCCS professors and students.
2. Add AI features professors asked for, then test and fix again: quiz questions from course notes; summaries of readings and lectures; an "Ask the course" helper; early warning for students at risk.
3. Roll out to all SIAS and IFMR faculty.
4. Full security test, with fixes.
5. Full launch: Canvas, Krea Exam and the academic parts of OneERP are switched off; code and training handed to Krea IT.

### What we need from Krea (slide 4, all nine)

1. Permission to use Krea Google sign-in.
2. Student and course data from OneERP through an API.
3. A live feed of biometric (ZKTeco) attendance data.
4. Grades data from Krea Exam and the official grade, TGPA and CGPA rules.
5. A Canvas data export for current courses.
6. Krea's written rules: academic handbook, attendance rules, leave policy.
7. Krea IT support: a contact person, space on Krea's cloud, and handling of real data.
8. KCCS professors and students willing to test in Phase 1.
9. A data-privacy agreement in line with India's data protection law (DPDP Act).

### Money

- **Development:** a total amount "X", to be discussed. No number on the slide.
- **Split:** 60% paid in parts after each phase (no breakdown); 40% paid one year after the full launch.
- **Maintenance:** our plan is to build the app and hand maintenance to Krea IT, as they do today. If Krea wants our team to maintain it and add new features, that is a yearly amount, to be discussed.
- **No cost comparison on the slides.** Background research is in `reports/Krea platform costs estimate.md` (Canvas likely about ₹45 lakh a year for 1,700 students; estimate, not Krea's real figure).

## Never

- No timelines on the slides.
- No team roles on the slides.
- Never name the supporting professor.
- Never claim the demo covers IFMR.
- Never promise fees, hostel, HR or placements.
- Never show the Canvas cost estimate on the slides.

## Still open (not on the slides)

- What happens when the team graduates.
- What exactly the deans should say "yes" to at the end of the meeting.
- The pass marks for the KCCS test.
