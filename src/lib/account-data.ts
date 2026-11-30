import { db } from "./db";
import { cleanProfile, offKinds, type Profile } from "./account";
import { moveCard, parseCards, setCard } from "./cards";
import { copyItemTo } from "./modules-data";

export async function getPrefs(userId: number) {
  const p = await db.userPref.findUnique({ where: { userId } });
  return { pronouns: p?.pronouns ?? "", bio: p?.bio ?? "", links: JSON.parse(p?.linksJson ?? "[]") as Profile["links"], off: [...offKinds(p?.noticesOff ?? "")] };
}

export async function saveProfile(userId: number, input: Profile) {
  const p = cleanProfile(input);
  const data = { pronouns: p.pronouns, bio: p.bio, linksJson: JSON.stringify(p.links) };
  await db.userPref.upsert({ where: { userId }, update: data, create: { userId, ...data } });
}

// `off` = the kinds this person does not want. Unknown names are dropped.
export async function saveNoticeKinds(userId: number, off: string[]) {
  const noticesOff = [...offKinds(off.join(","))].join(",");
  await db.userPref.upsert({ where: { userId }, update: { noticesOff }, create: { userId, noticesOff } });
}

export async function listShared(userId: number) {
  const rows = await db.sharedItem.findMany({ where: { toUserId: userId }, orderBy: { id: "desc" } });
  const names = new Map((await db.user.findMany({ where: { id: { in: rows.map((r) => r.fromUserId) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  return rows.map((r) => ({ id: r.id, title: r.title, type: r.itemType, from: names.get(r.fromUserId) ?? "Someone", sectionId: r.sectionId, itemId: r.itemId, at: r.createdAt }));
}

async function mine(id: number, userId: number) {
  const row = await db.sharedItem.findFirst({ where: { id, toUserId: userId } });
  if (!row) throw new Error("That shared item was not found in your Shared Content.");
  return row;
}

// Copies the item into a course the person teaches (it arrives unpublished in a new module), then the share is done.
export async function importShared(x: { id: number; userId: number; toSectionId: number }) {
  const row = await mine(x.id, x.userId);
  const staff = await db.enrollment.findFirst({ where: { sectionId: x.toSectionId, userId: x.userId, role: { in: ["TEACHER", "TA"] }, status: "ACTIVE" } });
  if (!staff) throw new Error("Pick a course you teach.");
  await copyItemTo({ sectionId: row.sectionId, id: row.itemId, toSectionId: x.toSectionId, toModuleId: 0, actorId: x.userId });
  await db.sharedItem.delete({ where: { id: row.id } });
}

export async function removeShared(x: { id: number; userId: number }) {
  await db.sharedItem.deleteMany({ where: { id: x.id, toUserId: x.userId } });
}

export async function postGlobal(x: { authorId: number; title: string; body: string; postAt: Date; until: Date | null }) {
  if (!x.title.trim()) throw new Error("Give the announcement a title.");
  if (x.until && x.until <= x.postAt) throw new Error("The end must be after the start.");
  return db.globalAnnouncement.create({ data: { authorId: x.authorId, title: x.title.trim(), body: x.body, postAt: x.postAt, until: x.until } });
}

export const currentGlobal = (now: Date) =>
  db.globalAnnouncement.findMany({ where: { postAt: { lte: now }, OR: [{ until: null }, { until: { gt: now } }] }, orderBy: { postAt: "desc" } });

export async function removeGlobal(id: number) {
  await db.globalAnnouncement.deleteMany({ where: { id } });
}

// Dashboard card choices (colour, nickname, order) live in UserPref.cardsJson.
export async function getCards(userId: number) {
  return parseCards((await db.userPref.findUnique({ where: { userId } }))?.cardsJson ?? "");
}

async function putCards(userId: number, cards: ReturnType<typeof parseCards>) {
  const cardsJson = JSON.stringify(cards);
  await db.userPref.upsert({ where: { userId }, update: { cardsJson }, create: { userId, cardsJson } });
}

// ponytail: no check that the person is in the course; a choice for a course they are not in is never shown.
export async function saveCardChoice(x: { userId: number; sectionId: number; color: string; nickname: string }) {
  await putCards(x.userId, setCard(await getCards(x.userId), x.sectionId, x));
}

// `shown` = the course ids on the screen now, so the move matches what the person sees.
export async function moveCardChoice(x: { userId: number; shown: number[]; sectionId: number; dir: "up" | "down" }) {
  const p = await getCards(x.userId);
  const kept = p.order.filter((id) => !x.shown.includes(id)); // the other list keeps its places
  await putCards(x.userId, { ...p, order: [...kept, ...moveCard(x.shown, p.order, x.sectionId, x.dir)] });
}
