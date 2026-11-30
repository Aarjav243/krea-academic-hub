import { MAX_COURSE_FILE } from "./storage";

// A Studio recording: a title, a video or audio type, and a size that fits. Returns the message to show, or null when fine.
export function validateStudio(x: { title: string; mime: string; size: number }): string | null {
  const title = x.title.trim();
  if (!title) return "Give the recording a title.";
  if (title.length > 120) return "A title can be 120 letters at most.";
  if (!/^(video|audio)\//.test(x.mime)) return "Only a video or audio recording can be saved.";
  if (x.size <= 0) return "The recording is empty. Record something first.";
  if (x.size > MAX_COURSE_FILE) return `That recording is bigger than ${MAX_COURSE_FILE / 1024 / 1024} MB.`;
  return null;
}
