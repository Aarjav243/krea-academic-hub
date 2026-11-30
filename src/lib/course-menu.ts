// The course menu, in Canvas order (intent.md section 6). A teacher can hide items from students and reorder them.
export const MENU = [
  ["home", "Home"], ["announcements", "Announcements"], ["assignments", "Assignments"], ["discussions", "Discussions"], ["grades", "Grades"],
  ["people", "People"], ["files", "Files"], ["syllabus", "Syllabus"], ["modules", "Modules"], ["pages", "Pages"], ["quizzes", "Quizzes"],
  ["rubrics", "Rubrics"], ["outcomes", "Outcomes"], ["attendance", "Attendance"], ["collaborations", "Collaborations"], ["notebook", "Notebook"],
  ["chat", "Chat"], ["google-drive", "Google Drive"], ["studio", "Studio"], ["bigbluebutton", "BigBlueButton"], ["settings", "Settings"],
] as const;

export type MenuItem = { key: string; label: string; hidden: boolean };

// hiddenCsv / orderCsv come from Section.navHidden / navOrder. Students get only the visible items (never Settings); teachers get all, with `hidden` set (for the eye-slash).
export function courseMenu(hiddenCsv: string, orderCsv: string, isTeacher: boolean): MenuItem[] {
  const hidden = new Set(hiddenCsv.split(",").filter(Boolean));
  const rank = new Map(orderCsv.split(",").filter(Boolean).map((k, i) => [k, i]));
  const all = MENU.map(([key, label], i) => ({ key, label, hidden: key !== "home" && hidden.has(key), i }));
  all.sort((a, b) => (rank.get(a.key) ?? 1000 + a.i) - (rank.get(b.key) ?? 1000 + b.i));
  return all.filter((m) => isTeacher || (!m.hidden && m.key !== "settings")).map(({ key, label, hidden }) => ({ key, label, hidden }));
}
