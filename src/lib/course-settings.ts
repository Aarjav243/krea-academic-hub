// Course Settings rules (tasks.md 3.13). Pure: no database.
import { MENU } from "./course-menu";

export const VISIBILITY = [["course", "Course members only"], ["institution", "Everyone at Krea"], ["public", "Public"]] as const;
export const TIME_ZONES = ["Asia/Kolkata", "UTC", "Europe/London", "America/New_York", "Asia/Singapore"];
export const LANGUAGES = ["English", "Hindi", "Telugu", "Tamil"];
export { HOME_PAGES } from "./pages";
// Switches that are only stored: the demo does not change behaviour for them.
export const FEATURES = [["anonymous-grading", "Anonymous Grading"], ["peer-review", "Peer Reviews"], ["student-planner", "Student Planner"], ["new-gradebook", "New Gradebook"], ["rce-enhancements", "Rich Content Editor enhancements"]] as const;
// Tiles on the Apps tab. Demo only: none of them connects to anything.
export const APPS = [["Google Drive", "Share files from Google Drive."], ["BigBlueButton", "Video classes and web meetings."], ["Studio", "Record and share course videos."], ["Turnitin", "Check hand-ins for copied work."], ["Zoom", "Schedule and join meetings."], ["Padlet", "Collect ideas on a shared wall."]] as const;

export type Settings = { timeZone: string; language: string; visibility: string; description: string; crossList: string[]; features: Record<string, boolean>; weightGroups: boolean };

// The JSON in Section.settingsJson; anything missing or odd falls back to the default.
export function parseSettings(json: string): Settings {
  let o: Record<string, unknown> = {};
  try { const v = JSON.parse(json); if (v && typeof v === "object") o = v; } catch { /* keep defaults */ }
  const str = (v: unknown, d: string) => (typeof v === "string" ? v : d);
  const features: Record<string, boolean> = {};
  if (o.features && typeof o.features === "object") for (const [k, v] of Object.entries(o.features)) if (typeof v === "boolean") features[k] = v;
  return {
    timeZone: str(o.timeZone, TIME_ZONES[0]), language: str(o.language, LANGUAGES[0]), description: str(o.description, ""),
    visibility: VISIBILITY.some(([k]) => k === o.visibility) ? (o.visibility as string) : "course",
    crossList: Array.isArray(o.crossList) ? o.crossList.filter((x): x is string => typeof x === "string") : [],
    features, weightGroups: o.weightGroups === true,
  };
}

// `order` lists every menu key once; `hidden` is the subset students do not see. Returns the two columns to save.
export function navFromForm(order: string[], hidden: string[]) {
  const keys = MENU.map(([k]) => k);
  for (const k of [...order, ...hidden]) if (!keys.includes(k as (typeof keys)[number])) throw new Error(`There is an unknown menu item: ${k}.`);
  if (new Set(order).size !== order.length) throw new Error("Each menu item can appear only once.");
  if (order.length !== keys.length) throw new Error("The order must include every menu item.");
  if (hidden.includes("home")) throw new Error("Home cannot be hidden.");
  if (hidden.includes("settings")) throw new Error("Settings cannot be hidden.");
  return { navOrder: order.join(","), navHidden: [...new Set(hidden)].join(",") };
}

// `own` is this section's code; `input` the codes typed in. Returns the cleaned list.
export function checkCrossList(own: string, input: string[]) {
  const list = [...new Set(input.map((c) => c.trim()).filter(Boolean))];
  if (list.includes(own)) throw new Error("A section cannot be cross-listed with itself.");
  if (list.length > 5) throw new Error("You can cross-list with at most five sections.");
  return list;
}
