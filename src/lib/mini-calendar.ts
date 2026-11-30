// A month as rows of 7 days (Sunday first), for the course home mini calendar. Pure: dates are UTC, like everywhere on the site.
export function monthGrid(today: Date): { label: string; weeks: (number | null)[][] } {
  const y = today.getUTCFullYear(), m = today.getUTCMonth();
  const first = new Date(Date.UTC(y, m, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  return { label: today.toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }), weeks };
}
