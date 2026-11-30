export type OutcomeInput = { title: string; description: string; masteryPoints: number };

// Returns the first problem in plain words, or null when the outcome is fine.
export function validateOutcome(o: OutcomeInput): string | null {
  const title = o.title.trim();
  if (!title) return "Give the outcome a title.";
  if (title.length > 120) return "A title can be 120 letters at most.";
  if (!(o.masteryPoints > 0)) return "Mastery points must be more than 0.";
  return null;
}
