// Pure rules for announcements (tasks.md 3.3). Nothing here touches the database.
type Window = { postAt: Date; availableUntil: Date | null };

// Delayed posting and "available until": students see an announcement only while it is live. Teachers see all three states.
export function announcementState(a: Window, now: Date): "scheduled" | "live" | "closed" {
  if (a.postAt > now) return "scheduled";
  if (a.availableUntil && a.availableUntil <= now) return "closed";
  return "live";
}

export function validateAnnouncement(a: { title: string; postAt: Date; availableUntil: Date | null }): string | null {
  if (!a.title.trim()) return "Give the announcement a title.";
  if (a.availableUntil && a.availableUntil <= a.postAt) return "The available-until date must be after the post date.";
  return null;
}

export const plainText = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

export function matchesSearch(a: { title: string; bodyHtml: string; author: string }, query: string): boolean {
  const q = query.trim().toLowerCase();
  return !q || [a.title, plainText(a.bodyHtml), a.author].some((t) => t.toLowerCase().includes(q));
}
