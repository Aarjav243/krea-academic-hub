import { expect, test } from "vitest";
import { inFolder, validateMessage } from "./inbox";

test("a message needs a person to send to, a subject and some words", () => {
  expect(validateMessage({ recipientIds: [], subject: "Hi", body: "<p>Hello</p>" })).toMatch(/recipient/i);
  expect(validateMessage({ recipientIds: [2], subject: "  ", body: "<p>Hello</p>" })).toMatch(/subject/i);
  expect(validateMessage({ recipientIds: [2], subject: "Hi", body: "<p> </p><br>" })).toMatch(/message/i);
  expect(validateMessage({ recipientIds: [2], subject: "x".repeat(300), body: "<p>Hello</p>" })).toMatch(/subject/i);
  expect(validateMessage({ recipientIds: [2], subject: "Hi", body: "<p>Hello</p>" })).toBeNull();
});

test("folders: Inbox hides archived, Unread is unread and not archived, Starred, Sent, Archived", () => {
  const row = (o: Partial<{ unread: boolean; starred: boolean; archived: boolean; sent: boolean }> = {}) => ({ unread: false, starred: false, archived: false, sent: false, ...o });
  expect(inFolder(row(), "inbox")).toBe(true);
  expect(inFolder(row({ archived: true }), "inbox")).toBe(false);
  expect(inFolder(row({ unread: true }), "unread")).toBe(true);
  expect(inFolder(row({ unread: true, archived: true }), "unread")).toBe(false);
  expect(inFolder(row(), "unread")).toBe(false);
  expect(inFolder(row({ starred: true }), "starred")).toBe(true);
  expect(inFolder(row(), "starred")).toBe(false);
  expect(inFolder(row({ sent: true }), "sent")).toBe(true);
  expect(inFolder(row(), "sent")).toBe(false);
  expect(inFolder(row({ archived: true }), "archived")).toBe(true);
  expect(inFolder(row(), "archived")).toBe(false);
});
