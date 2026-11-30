// Rules for the course tools (tasks.md 5.1-5.3). Each returns the first problem in plain words, or null.
export function validateCollab(x: { title: string }): string | null {
  const title = x.title.trim();
  if (!title) return "Give the collaboration a title.";
  if (title.length > 120) return "A title can be 120 letters at most.";
  return null;
}

// Chat is plain text (shown as text, never as HTML).
export function validateChat(body: string): string | null {
  const text = body.trim();
  if (!text) return "Type a message first.";
  if (text.length > 1000) return "A message can be 1000 letters at most.";
  return null;
}
