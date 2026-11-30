// Pure rules for course pages (tasks.md 3.2). Nothing here touches the database.
export const EDITORS = [["teachers", "Only teachers"], ["students", "Teachers and students"], ["anyone", "Anyone in the course"]] as const;
export const HOME_PAGES = [["activity", "Course Activity Stream"], ["front", "Pages Front Page"], ["modules", "Course Modules"], ["assignments", "Assignments List"], ["syllabus", "Syllabus"]] as const;

// "new" is the create route and "front_page" opens the front page, so no page may take them.
const RESERVED = ["new", "front_page"];

export function pageSlug(title: string, taken: string[]): string {
  const base = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "page";
  const used = new Set([...taken, ...RESERVED]);
  let slug = base, n = 2;
  while (used.has(slug)) slug = `${base}-${n++}`;
  return slug;
}

export const pageVisible = (p: { published: boolean; publishAt: Date | null }, now: Date) => p.published && (!p.publishAt || p.publishAt <= now);

// Staff may always edit; a student may edit only when the page says students (or anyone) can. `isStaff` is false for any other member.
export const canEditPage = (editableBy: string, isStaff: boolean) => isStaff || editableBy === "students" || editableBy === "anyone";

// What the course home shows. A front page that does not exist, or a value we do not know, falls back to the activity stream.
export function homeTarget(homePage: string, hasFrontPage: boolean): (typeof HOME_PAGES)[number][0] {
  const known = HOME_PAGES.some(([k]) => k === homePage);
  if (!known || (homePage === "front" && !hasFrontPage)) return "activity";
  return homePage as (typeof HOME_PAGES)[number][0];
}
