// Pure rules for the dashboard course cards (tasks.md 3.18): colour, nickname and order, saved per person in UserPref.cardsJson.
export const CARD_COLORS = ["#2B5A9A", "#0B874B", "#9B2B6E", "#C23C2B", "#7B5EA7", "#0E7C86"];

export type CardPrefs = { order: number[]; cards: Record<number, { color?: string; nickname?: string }> };

// Bad or old saved text is read as "no choices" rather than breaking the dashboard.
export function parseCards(json: string): CardPrefs {
  let raw: { order?: unknown; cards?: unknown } = {};
  try { raw = JSON.parse(json) ?? {}; } catch { /* use the empty choices */ }
  const order = Array.isArray(raw.order) ? raw.order.filter((n): n is number => Number.isInteger(n)) : [];
  const cards: CardPrefs["cards"] = {};
  for (const [k, v] of Object.entries((raw.cards && typeof raw.cards === "object" ? raw.cards : {}) as Record<string, { color?: unknown; nickname?: unknown }>)) {
    const color = typeof v?.color === "string" && CARD_COLORS.includes(v.color) ? v.color : undefined;
    const nickname = typeof v?.nickname === "string" && v.nickname.trim() ? v.nickname.trim().slice(0, 40) : undefined;
    cards[Number(k)] = { ...(color && { color }), ...(nickname && { nickname }) };
  }
  return { order, cards };
}

// A blank colour or nickname clears that choice.
export function setCard(p: CardPrefs, sectionId: number, x: { color: string; nickname: string }): CardPrefs {
  const nickname = x.nickname.trim();
  if (x.color && !CARD_COLORS.includes(x.color)) throw new Error("Pick a colour from the list.");
  if (nickname.length > 40) throw new Error("A nickname can be 40 letters at most.");
  const card = { ...(x.color && { color: x.color }), ...(nickname && { nickname }) };
  const cards = { ...p.cards };
  if (Object.keys(card).length) cards[sectionId] = card; else delete cards[sectionId];
  return { ...p, cards };
}

// Saved order first; courses not in it (new ones) follow in their own order.
export function orderCards<T extends { sectionId: number }>(list: T[], order: number[]): T[] {
  const rank = new Map(order.map((id, i) => [id, i]));
  return list.map((c, i) => ({ c, i })).sort((a, b) => (rank.get(a.c.sectionId) ?? 1000 + a.i) - (rank.get(b.c.sectionId) ?? 1000 + b.i)).map((x) => x.c);
}

// The new order of the cards on screen after moving one a place. At either end nothing changes.
export function moveCard(shown: number[], order: number[], id: number, dir: "up" | "down"): number[] {
  const now = orderCards(shown.map((sectionId) => ({ sectionId })), order).map((c) => c.sectionId);
  const i = now.indexOf(id);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= now.length) return now;
  [now[i], now[j]] = [now[j], now[i]];
  return now;
}
