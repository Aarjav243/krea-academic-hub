import { expect, test } from "vitest";
import { validateStudio } from "./studio";

test("a recording needs a title, a video or audio type, and a size that fits", () => {
  expect(validateStudio({ title: "  ", mime: "video/webm", size: 10 })).toBe("Give the recording a title.");
  expect(validateStudio({ title: "x".repeat(121), mime: "video/webm", size: 10 })).toBe("A title can be 120 letters at most.");
  expect(validateStudio({ title: "Intro", mime: "application/pdf", size: 10 })).toBe("Only a video or audio recording can be saved.");
  expect(validateStudio({ title: "Intro", mime: "video/webm", size: 0 })).toBe("The recording is empty. Record something first.");
  expect(validateStudio({ title: "Intro", mime: "video/webm", size: 201 * 1024 * 1024 })).toBe("That recording is bigger than 200 MB.");
  expect(validateStudio({ title: "Intro", mime: "video/webm;codecs=vp8", size: 5000 })).toBeNull();
  expect(validateStudio({ title: "Voice", mime: "audio/webm", size: 5000 })).toBeNull();
});
