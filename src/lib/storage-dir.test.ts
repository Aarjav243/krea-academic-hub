import { isAbsolute } from "node:path";
import { expect, test, vi } from "vitest";

test("the storage folder is an absolute path, and STORAGE_DIR moves it", async () => {
  vi.resetModules();
  delete process.env.STORAGE_DIR;
  const { STORAGE_DIR } = await import("./storage-dir");
  expect(isAbsolute(STORAGE_DIR)).toBe(true);
  expect(STORAGE_DIR.endsWith("storage")).toBe(true);

  vi.resetModules();
  process.env.STORAGE_DIR = "elsewhere/files";
  const moved = await import("./storage-dir");
  expect(isAbsolute(moved.STORAGE_DIR)).toBe(true);
  expect(moved.STORAGE_DIR.replaceAll("\\", "/").endsWith("elsewhere/files")).toBe(true);
  delete process.env.STORAGE_DIR;
});
