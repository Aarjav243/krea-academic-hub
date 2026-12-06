import { cache } from "react";
import { db } from "./db";

const DEFAULT_TODAY = new Date(Date.UTC(2026, 7, 26)); // Wed 26 Aug 2026, week 8 of the current trimester

// The site's "today". Everything that depends on the date (sessions so far, registration) reads this, never `new Date()`.
// cache: read once per page view, not once per caller.
export const getToday = cache(async (): Promise<Date> => (await db.demoSettings.findUnique({ where: { id: 1 } }))?.today ?? DEFAULT_TODAY);
