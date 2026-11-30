import { expect, test } from "vitest";
import { cleanHtml } from "./sanitize";

test("scripts, event handlers, javascript links and iframes are removed", () => {
  const out = cleanHtml(
    '<p onclick="x()">Hi <script>alert(1)</script><img src="a.png" onerror="alert(2)"><a href="javascript:alert(3)">go</a><iframe src="https://evil.test"></iframe></p>',
  );
  expect(out).not.toMatch(/script|onclick|onerror|javascript:|iframe/i);
  expect(out).toContain("Hi");
  expect(out).toContain("go");
});

test("what the editor makes is kept", () => {
  const html =
    '<h2>Title</h2><p style="text-align:center"><strong>bold</strong> <em>it</em> <a href="https://krea.test/x" target="_blank">link</a></p>' +
    '<ul><li>one</li></ul><table><tbody><tr><td colspan="2">cell</td></tr></tbody></table><img src="/files/3" alt="pic"><img src="data:image/png;base64,AAAA" alt="p2">';
  const out = cleanHtml(html);
  for (const part of ["<h2>", "<strong>bold</strong>", 'href="https://krea.test/x"', "<li>one</li>", 'colspan="2"', 'src="/files/3"', "text-align:center", "data:image/png"]) expect(out).toContain(part);
});

test("empty or missing text gives an empty string", () => {
  expect(cleanHtml("")).toBe("");
  expect(cleanHtml(null)).toBe("");
  expect(cleanHtml(undefined)).toBe("");
});

test("a Studio video player is kept only when it plays one of our own files", () => {
  expect(cleanHtml('<video controls src="/files/7"></video>')).toContain('src="/files/7"');
  expect(cleanHtml('<video controls src="/files/7"></video>')).toContain("controls");
  for (const bad of ['https://evil.test/x.mp4', "javascript:alert(1)", "/files/7/../../x", "//evil.test/x"]) expect(cleanHtml(`<video controls src="${bad}"></video>`)).not.toContain("video");
  expect(cleanHtml('<video controls src="/files/7" onplay="x()"></video>')).not.toContain("onplay");
});
