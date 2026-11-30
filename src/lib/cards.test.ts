import { describe, expect, it } from "vitest";
import { CARD_COLORS, moveCard, orderCards, parseCards, setCard } from "./cards";

describe("dashboard card choices", () => {
  it("reads bad or empty saved text as no choices", () => {
    expect(parseCards("")).toEqual({ order: [], cards: {} });
    expect(parseCards("not json")).toEqual({ order: [], cards: {} });
    expect(parseCards('{"order":["x",3],"cards":{"5":{"color":"#000","nickname":7}}}')).toEqual({ order: [3], cards: { 5: {} } });
  });

  it("keeps a nickname (trimmed) and a colour from the palette only", () => {
    const p = setCard(parseCards("{}"), 5, { color: CARD_COLORS[1], nickname: "  Data lab  " });
    expect(p.cards[5]).toEqual({ color: CARD_COLORS[1], nickname: "Data lab" });
    expect(() => setCard(p, 5, { color: "#123456", nickname: "" })).toThrow(/colour/i);
    expect(() => setCard(p, 5, { color: "", nickname: "x".repeat(41) })).toThrow(/40/);
    // blank values clear the choice
    expect(setCard(p, 5, { color: "", nickname: " " }).cards[5]).toBeUndefined();
  });

  it("orders cards by the saved order; new courses go last in their own order", () => {
    const list = [{ sectionId: 1 }, { sectionId: 2 }, { sectionId: 3 }, { sectionId: 4 }];
    expect(orderCards(list, [3, 1]).map((c) => c.sectionId)).toEqual([3, 1, 2, 4]);
    expect(orderCards(list, []).map((c) => c.sectionId)).toEqual([1, 2, 3, 4]);
  });

  it("moves a card one place and ignores the ends", () => {
    const shown = [1, 2, 3];
    expect(moveCard(shown, [], 2, "up")).toEqual([2, 1, 3]);
    expect(moveCard(shown, [], 2, "down")).toEqual([1, 3, 2]);
    expect(moveCard(shown, [], 1, "up")).toEqual([1, 2, 3]);
    expect(moveCard(shown, [], 3, "down")).toEqual([1, 2, 3]);
    // a saved order is respected (course 9 is not shown, so it drops out)
    expect(moveCard([1, 2, 3], [3, 9, 1], 1, "up")).toEqual([1, 3, 2]);
  });
});
