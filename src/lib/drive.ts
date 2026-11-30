// Rules for the Google Drive demo (tasks.md 5.4). Pure: no database.
// A person may attach a file from their own Drive (no course set), or one a teacher shared with this very course.
export const canAttach = (file: { ownerId: number; sectionId: number | null }, userId: number, sectionId: number) =>
  file.ownerId === userId || file.sectionId === sectionId;

export const driveLabel = (kind: string) => ({ doc: "Google Doc", sheet: "Google Sheet", slides: "Google Slides", pdf: "PDF" })[kind] ?? "File";
