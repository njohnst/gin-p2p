import { describe, expect, it } from "vitest";
import { parseCards, sortBySuit } from "./cards";
import { bestArrangement, bestDefence, deadwoodOf, findMelds } from "./melds";

const c = parseCards;

describe("melds", () => {
  it("finds sets and runs, with the ace low only", () => {
    expect(findMelds(c("AS 2S 3S"))).toHaveLength(1);
    expect(findMelds(c("QS KS AS"))).toHaveLength(0);
    // Never across suits, although the king of spades and the ace of hearts are adjacent numbers.
    expect(findMelds(c("QS KS AH"))).toHaveLength(0);
    // A set of four, and the four sets of three in it.
    expect(findMelds(c("7S 7H 7C 7D"))).toHaveLength(5);
  });

  it("counts deadwood: ace 1, court cards 10", () => {
    expect(deadwoodOf(c("AS 5H JC KD"))).toBe(26);
    expect(deadwoodOf([])).toBe(0);
  });

  it("uses a shared card where it saves the most", () => {
    // The 7 of spades fits both the set and the run: the run leaves 14, the set 5 + 6 = 11.
    expect(deadwoodOf(c("7S 7H 7C 5S 6S"))).toBe(11);
    // With 8 of spades too, the run may start at the 7 or the 5.
    expect(deadwoodOf(c("7S 7H 7C 5S 6S 8S"))).toBe(14);
  });

  it("splits a set of four to complete a run", () => {
    expect(deadwoodOf(c("7S 7H 7C 7D 8S 9S"))).toBe(0);
  });

  it("picks, among equals, the melds that take the fewest lay-offs", () => {
    // Three 5s + run 6-7-8 of hearts, or the run 5-6-7-8 leaving two 5s: only one is optimal here.
    const { melds, value } = bestArrangement(c("5S 5H 5C 5D 6H 7H 8H"));
    expect(value).toBe(0);
    // Set of four (nothing fits) + 6-7-8 (two ends) beats set of three + 5-6-7-8.
    expect(melds.map((meld) => meld.length).sort()).toEqual([3, 4]);
    expect(melds.find((meld) => meld.length === 4)).toEqual(c("5S 5H 5C 5D"));
  });
});

describe("lay-offs", () => {
  it("extends runs card after card, and sets of three", () => {
    const defence = bestDefence(c("7S 8S 2H KD QC"), [c("4S 5S 6S"), c("2S 2C 2D")]);
    expect(defence.value).toBe(20);
    expect(sortBySuit(defence.layOffs.map(({ card }) => card))).toEqual(sortBySuit(c("7S 8S 2H")));
    expect(defence.layOffs.find(({ card }) => card === c("2H")[0]).meld).toBe(1);
  });

  it("does not go past the ace or the king into another suit", () => {
    // KS is 12 and AH is 13.
    expect(bestDefence(c("AH"), [c("JS QS KS")]).layOffs).toEqual([]);
    expect(bestDefence(c("KS"), [c("AH 2H 3H")]).layOffs).toEqual([]);
  });

  it("breaks its own meld when laying off saves more", () => {
    // Keeping 7-7-7 leaves the 8 of spades; laying off 7 and 8 of spades would leave 14.
    expect(bestDefence(c("7S 7H 7C 8S"), [c("4S 5S 6S")]).value).toBe(8);
    // With a fourth 7, the 7 of spades is free to carry the 8 with it.
    const defence = bestDefence(c("7S 7H 7C 7D 8S"), [c("4S 5S 6S")]);
    expect(defence.value).toBe(0);
    expect(defence.layOffs.map(({ card }) => card)).toEqual(c("7S 8S"));
  });
});
