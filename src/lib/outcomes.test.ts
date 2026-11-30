import { describe, expect, it } from "vitest";
import { validateOutcome } from "./outcomes";

describe("outcome rules", () => {
  it("needs a title of at most 120 letters", () => {
    expect(validateOutcome({ title: "  ", description: "", masteryPoints: 3 })).toBe("Give the outcome a title.");
    expect(validateOutcome({ title: "x".repeat(121), description: "", masteryPoints: 3 })).toBe("A title can be 120 letters at most.");
  });

  it("needs mastery points above zero", () => {
    expect(validateOutcome({ title: "Read data", description: "", masteryPoints: 0 })).toBe("Mastery points must be more than 0.");
    expect(validateOutcome({ title: "Read data", description: "", masteryPoints: Number.NaN })).toBe("Mastery points must be more than 0.");
  });

  it("accepts a good outcome, with or without a description", () => {
    expect(validateOutcome({ title: "Read data", description: "", masteryPoints: 3 })).toBeNull();
    expect(validateOutcome({ title: "Read data", description: "Loads a CSV.", masteryPoints: 4.5 })).toBeNull();
  });
});
