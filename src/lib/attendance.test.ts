import { expect, test } from "vitest";
import { attendanceMarks, attendanceStats, generateSessions, leaveStatus, resolveStatus, withLeave } from "./attendance";

const utc = (y: number, m: number, d: number, h = 0, min = 0) => new Date(Date.UTC(y, m - 1, d, h, min));
const term = { start: utc(2026, 7, 6), end: utc(2026, 9, 18) };
const wed = { id: 1, dayOfWeek: 3, startTime: "09:00", endTime: "10:30", room: "NAB-2A" };

// A7.1
test("sessions run from term start to today, today included", () => {
  const s = generateSessions([wed], term, utc(2026, 8, 26));
  expect(s).toHaveLength(8);
  expect(s[0].date).toEqual(utc(2026, 7, 8));
  expect(s[7].date).toEqual(utc(2026, 8, 26));
  expect(s[0].startsAt).toEqual(utc(2026, 7, 8, 9, 0));
  expect(s[0].endsAt).toEqual(utc(2026, 7, 8, 10, 30));
  expect(s[0]).toMatchObject({ slotId: 1, room: "NAB-2A" });
});

test("no sessions before the term starts; none after the term ends; a Sunday slot works", () => {
  expect(generateSessions([wed], term, utc(2026, 7, 5))).toEqual([]);
  expect(generateSessions([wed], term, utc(2027, 1, 1))).toHaveLength(11); // 8 Jul .. 16 Sep
  const sun = { ...wed, id: 2, dayOfWeek: 7 };
  expect(generateSessions([sun], term, utc(2026, 7, 12)).map((x) => x.date)).toEqual([utc(2026, 7, 12)]);
});

test("sessions from several slots come back in date order", () => {
  const mon = { ...wed, id: 3, dayOfWeek: 1, startTime: "14:00", endTime: "15:00" };
  const s = generateSessions([wed, mon], term, utc(2026, 7, 13));
  expect(s.map((x) => x.slotId)).toEqual([3, 1, 3]); // Mon 6, Wed 8, Mon 13
});

// A7.2
const session = { startsAt: utc(2026, 8, 26, 9, 0), endsAt: utc(2026, 8, 26, 10, 30) };

test("no entry and no punch is Absent", () => {
  expect(resolveStatus(session, [], [])).toEqual({ status: "ABSENT", source: "NONE" });
});

test("a punch from 15 minutes before start to the end is Present (biometric)", () => {
  const at = (h: number, m: number) => [{ punchedAt: utc(2026, 8, 26, h, m) }];
  expect(resolveStatus(session, [], at(8, 45)).status).toBe("PRESENT");
  expect(resolveStatus(session, [], at(10, 30))).toEqual({ status: "PRESENT", source: "BIOMETRIC" });
  expect(resolveStatus(session, [], at(8, 44)).status).toBe("ABSENT");
  expect(resolveStatus(session, [], at(10, 31)).status).toBe("ABSENT");
});

test("a manual entry beats a punch, and the latest manual entry wins", () => {
  const punch = [{ punchedAt: utc(2026, 8, 26, 9, 0) }];
  const absent = { status: "ABSENT" as const, createdAt: utc(2026, 8, 26, 11, 0) };
  const present = { status: "PRESENT" as const, createdAt: utc(2026, 8, 26, 12, 0) };
  expect(resolveStatus(session, [absent], punch)).toEqual({ status: "ABSENT", source: "MANUAL" });
  expect(resolveStatus(session, [present, absent], [])).toEqual({ status: "PRESENT", source: "MANUAL" });
  expect(resolveStatus(session, [absent, present], punch).status).toBe("PRESENT");
});

// A7.3
const A = { kind: "ADMIN" as const, sectionId: null };
const P = (sectionId: number) => ({ kind: "PROFESSOR" as const, sectionId });
const yes = "APPROVED" as const;
const no = "REJECTED" as const;

test("leave is Pending until admin and every affected professor approve", () => {
  expect(leaveStatus([], [1, 2])).toBe("PENDING");
  expect(leaveStatus([{ ...A, decision: yes }, { ...P(1), decision: yes }], [1, 2])).toBe("PENDING");
  expect(leaveStatus([{ ...P(1), decision: yes }, { ...P(2), decision: yes }], [1, 2])).toBe("PENDING");
  expect(leaveStatus([{ ...A, decision: yes }, { ...P(1), decision: yes }, { ...P(2), decision: yes }], [1, 2])).toBe("APPROVED");
});

test("any rejection means Rejected, even with approvals missing", () => {
  expect(leaveStatus([{ ...P(2), decision: no }], [1, 2])).toBe("REJECTED");
  expect(leaveStatus([{ ...A, decision: no }, { ...P(1), decision: yes }], [1])).toBe("REJECTED");
});

test("a professor of an unaffected course does not count", () => {
  expect(leaveStatus([{ ...A, decision: yes }, { ...P(9), decision: yes }], [1])).toBe("PENDING");
});

test("approved leave turns Absent into Leave inside the range only; Present stays Present", () => {
  const range = [{ fromDate: utc(2026, 8, 24), toDate: utc(2026, 8, 26) }];
  expect(withLeave("ABSENT", utc(2026, 8, 25), range)).toBe("LEAVE");
  expect(withLeave("ABSENT", utc(2026, 8, 26), range)).toBe("LEAVE");
  expect(withLeave("ABSENT", utc(2026, 8, 27), range)).toBe("ABSENT");
  expect(withLeave("PRESENT", utc(2026, 8, 25), range)).toBe("PRESENT");
  expect(withLeave("ABSENT", utc(2026, 8, 25), [])).toBe("ABSENT");
});

// A7.4, A7.5
const P_ = "PRESENT" as const, A_ = "ABSENT" as const, L_ = "LEAVE" as const;

test("percentage counts Present and Leave, one decimal, dash when no sessions", () => {
  expect(attendanceStats([P_, P_, A_])).toMatchObject({ present: 2, absent: 1, leave: 0, held: 3, pct: 66.7 });
  expect(attendanceStats([P_, L_, A_, A_])).toMatchObject({ leave: 1, pct: 50 });
  expect(attendanceStats([])).toMatchObject({ held: 0, pct: null, eligible: true });
});

test("below 75 is not eligible; exactly 75 is", () => {
  expect(attendanceStats([P_, P_, P_, A_]).eligible).toBe(true);
  expect(attendanceStats([P_, P_, A_, A_]).eligible).toBe(false);
  expect(attendanceStats([...Array(73).fill(P_), ...Array(27).fill(A_)]).eligible).toBe(false); // 73.0
});

test("the 75 check uses the rounded number the student sees", () => {
  const s = attendanceStats([...Array(2999).fill(P_), ...Array(1001).fill(A_)]); // 74.975 -> 75
  expect(s.pct).toBe(75);
  expect(s.eligible).toBe(true);
});

// A7.6
const stats = (present: number, leave: number, absent: number) => attendanceStats([...Array(present).fill(P_), ...Array(leave).fill(L_), ...Array(absent).fill(A_)]);

test("marks rule none gives 0", () => {
  expect(attendanceMarks({ kind: "NONE" }, stats(10, 0, 0))).toBe(0);
});

test("all-or-nothing gives X at or above the threshold, else 0", () => {
  const rule = { kind: "ALL_OR_NOTHING" as const, marks: 10, thresholdPct: 75 };
  expect(attendanceMarks(rule, stats(3, 0, 1))).toBe(10);
  expect(attendanceMarks(rule, stats(2, 1, 1))).toBe(10); // leave counts as present
  expect(attendanceMarks(rule, stats(2, 0, 2))).toBe(0);
  expect(attendanceMarks(rule, stats(0, 0, 0))).toBe(0); // no sessions yet
});

test("per-class gives Z per Present or Leave, capped at M, without float noise", () => {
  const rule = { kind: "PER_CLASS" as const, perClass: 0.5, cap: 5 };
  expect(attendanceMarks(rule, stats(6, 2, 4))).toBe(4);
  expect(attendanceMarks(rule, stats(20, 0, 0))).toBe(5);
  expect(attendanceMarks({ kind: "PER_CLASS", perClass: 0.1, cap: 5 }, stats(3, 0, 0))).toBe(0.3);
});
