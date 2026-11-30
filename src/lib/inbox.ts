// Inbox rules (tasks.md 3.16). Pure.
export type Folder = "inbox" | "unread" | "starred" | "sent" | "archived";
export const FOLDERS: { id: Folder; label: string }[] = [
  { id: "inbox", label: "Inbox" },
  { id: "unread", label: "Unread" },
  { id: "starred", label: "Starred" },
  { id: "sent", label: "Sent" },
  { id: "archived", label: "Archived" },
];

export type ThreadMarks = { unread: boolean; starred: boolean; archived: boolean; sent: boolean };

export function inFolder(t: ThreadMarks, folder: Folder): boolean {
  switch (folder) {
    case "inbox": return !t.archived;
    case "unread": return t.unread && !t.archived;
    case "starred": return t.starred;
    case "sent": return t.sent;
    case "archived": return t.archived;
  }
}

const words = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").trim();

// null when fine, else the message to show.
export function validateMessage(m: { recipientIds: number[]; subject: string; body: string }): string | null {
  if (!m.recipientIds.length) return "Choose at least one recipient.";
  if (!m.subject.trim()) return "Add a subject.";
  if (m.subject.length > 255) return "The subject is too long (255 letters at most).";
  if (!words(m.body)) return "Write a message.";
  return null;
}

// A short plain-text line for the list view.
export const preview = (html: string, max = 90) => {
  const t = words(html).replace(/\s+/g, " ");
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};
