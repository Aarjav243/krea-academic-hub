import { db } from "./db";
import { keepNotices, offKinds } from "./account";

type Notice = { userId: number; kind: string; title: string; link?: string | null };

// The one way to send a notification: a person who turned that kind off (Account > Notifications) does not get it.
export async function noticeRows<T extends Notice>(rows: T[]): Promise<T[]> {
  if (!rows.length) return rows;
  const prefs = await db.userPref.findMany({ where: { userId: { in: [...new Set(rows.map((r) => r.userId))] }, noticesOff: { not: "" } }, select: { userId: true, noticesOff: true } });
  return keepNotices(rows, new Map(prefs.map((p) => [p.userId, offKinds(p.noticesOff)])));
}

export async function notify(rows: Notice[]) {
  const keep = await noticeRows(rows);
  if (keep.length) await db.notification.createMany({ data: keep });
}
