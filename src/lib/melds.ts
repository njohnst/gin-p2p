/**
 * Melds: sets (3-4 cards of a rank) and runs (3+ consecutive cards of a suit, ace low).
 *
 * Hands have at most 11 cards, so every way of melding one can be enumerated. That is what makes
 * the deadwood counts (and the defender's lay-offs) exact rather than greedy.
 */
import { Card, rankOf, sortByRank, sortBySuit, suitOf, sumValues } from "~/lib/cards";

export interface Arrangement {
  melds: Card[][];
  /** Unmatched cards. */
  deadwood: Card[];
  /** Total value of the unmatched cards. */
  value: number;
}

export interface LayOff {
  card: Card;
  /** Index of the knocker's meld it was added to. */
  meld: number;
}

export interface Defence extends Arrangement {
  layOffs: LayOff[];
}

export const isSet = (meld: Card[]): boolean => rankOf(meld[0]) === rankOf(meld[1]);

/** Every meld that can be made from the cards, sub-melds included. */
export function findMelds(cards: Card[]): Card[][] {
  const melds: Card[][] = [];

  for (let rank = 0; rank < 13; rank++) {
    const same = cards.filter((card) => rankOf(card) === rank);
    if (same.length === 3) melds.push(same);
    if (same.length === 4) {
      melds.push(same);
      same.forEach((left) => melds.push(same.filter((card) => card !== left)));
    }
  }

  const sorted = sortBySuit(cards);
  for (let start = 0; start < sorted.length; start++) {
    let end = start + 1;
    while (
      end < sorted.length &&
      sorted[end] === sorted[end - 1] + 1 &&
      suitOf(sorted[end]) === suitOf(sorted[start])
    ) {
      end++;
      if (end - start >= 3) melds.push(sorted.slice(start, end));
    }
  }

  return melds;
}

/** Every way to split the cards into disjoint melds and deadwood (including melding nothing). */
export function arrangements(cards: Card[]): Arrangement[] {
  const melds = findMelds(cards);
  const masks = melds.map((meld) => meld.reduce((mask, card) => mask | (1 << cards.indexOf(card)), 0));
  const results: Arrangement[] = [];

  const visit = (from: number, used: number, chosen: number[]) => {
    const deadwood = cards.filter((_, i) => !(used & (1 << i)));
    results.push({ melds: chosen.map((i) => melds[i]), deadwood, value: sumValues(deadwood) });
    for (let i = from; i < melds.length; i++) {
      if (!(masks[i] & used)) visit(i + 1, used | masks[i], [...chosen, i]);
    }
  };
  visit(0, 0, []);

  return results;
}

/** How many different cards an opponent could lay off directly on these melds. */
function openings(melds: Card[][]): number {
  return melds.reduce((count, meld) => {
    if (isSet(meld)) return count + (meld.length === 3 ? 1 : 0);
    return count + (rankOf(meld[0]) > 0 ? 1 : 0) + (rankOf(meld[meld.length - 1]) < 12 ? 1 : 0);
  }, 0);
}

/**
 * The arrangement with the least deadwood. Among equals, the one offering the opponent the fewest
 * places to lay off (decided from these cards alone: it never looks at the opponent's hand).
 */
export function bestArrangement(cards: Card[]): Arrangement {
  const best = arrangements(cards).reduce((a, b) =>
    b.value < a.value || (b.value === a.value && openings(b.melds) < openings(a.melds)) ? b : a
  );
  return { ...best, deadwood: sortByRank(best.deadwood) };
}

export function deadwoodOf(cards: Card[]): number {
  return arrangements(cards).reduce((least, { value }) => Math.min(least, value), Infinity);
}

/** Lay off as many of the cards as possible. Runs first: they can take several cards in a row. */
function layOffOn(cards: Card[], melds: Card[][]): { layOffs: LayOff[]; left: Card[] } {
  const extended = melds.map((meld) => [...meld]);
  const layOffs: LayOff[] = [];
  let left = [...cards];

  const place = (fits: (card: Card, meld: Card[]) => boolean) => {
    for (let i = 0; i < left.length; i++) {
      const card = left[i];
      const meld = extended.findIndex((candidate) => fits(card, candidate));
      if (meld < 0) continue;
      extended[meld] = sortBySuit([...extended[meld], card]);
      layOffs.push({ card, meld });
      left = left.filter((other) => other !== card);
      // A longer run may now take a card it refused before.
      i = -1;
    }
  };

  place(
    (card, meld) =>
      !isSet(meld) && suitOf(card) === suitOf(meld[0]) && (card === meld[0] - 1 || card === meld[meld.length - 1] + 1)
  );
  place((card, meld) => isSet(meld) && meld.length === 3 && rankOf(card) === rankOf(meld[0]));

  return { layOffs, left };
}

/** The defender's best answer to a knock: own melds plus lay-offs leaving the least deadwood. */
export function bestDefence(cards: Card[], knockerMelds: Card[][]): Defence {
  let best: Defence | null = null;
  arrangements(cards).forEach(({ melds, deadwood }) => {
    const { layOffs, left } = layOffOn(deadwood, knockerMelds);
    const value = sumValues(left);
    if (!best || value < best.value || (value === best.value && layOffs.length < best.layOffs.length)) {
      best = { melds, deadwood: sortByRank(left), value, layOffs };
    }
  });
  return best;
}
