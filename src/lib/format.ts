// Dates as text, the same on the server and in the browser. Class times are UTC clock times (see attendance.ts).
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const p2 = (n: number) => String(n).padStart(2, "0");

export const fmtDate = (d: Date) => `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
export const fmtShortDate = (d: Date) => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
export const fmtTime = (d: Date) => `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
export const fmtDateTime = (d: Date) => `${fmtShortDate(d)}, ${fmtTime(d)}`;
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
