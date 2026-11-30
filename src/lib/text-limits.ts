// One cap for titles and one for rich-text bodies, so nobody can fill the database with a huge post.
// A body can hold small pictures (the editor refuses pictures over 1 MB), so the body cap is large.
export const MAX_TITLE = 200;
export const MAX_BODY = 2_000_000;

export function checkLength(title: string | null, ...bodies: (string | null | undefined)[]) {
  if (title && title.length > MAX_TITLE) throw new Error(`A title can be ${MAX_TITLE} letters at most.`);
  if (bodies.some((b) => b && b.length > MAX_BODY)) throw new Error("That text is too long. Remove some of it, or use a file for big pictures.");
}
