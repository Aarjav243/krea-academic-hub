import { resolve } from "node:path";

// The one place that says where uploaded files live. Fixed when the app starts, so it does not move with the folder a command is run from.
// Set STORAGE_DIR to keep files somewhere else (for example a disk that is not wiped on deploy).
export const STORAGE_DIR = resolve(process.env.STORAGE_DIR || "storage");
