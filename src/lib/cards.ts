/**
 * Cards are integers 0-51: suit * 13 + rank, with rank 0 (ace, always low) to 12 (king).
 */
export type Card = number;

export const DECK_SIZE = 52;
export const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
export const SUITS = ["♠", "♥", "♣", "♦"];
export const SUIT_NAMES = ["spades", "hearts", "clubs", "diamonds"];
const RANK_NAMES = ["ace", "2", "3", "4", "5", "6", "7", "8", "9", "10", "jack", "queen", "king"];

export const rankOf = (card: Card): number => card % 13;
export const suitOf = (card: Card): number => Math.floor(card / 13);
export const isRed = (card: Card): boolean => suitOf(card) % 2 === 1;

/** Deadwood value: ace 1, pips at face value, court cards 10. */
export const valueOf = (card: Card): number => Math.min(rankOf(card) + 1, 10);
export const sumValues = (cards: Card[]): number => cards.reduce((sum, card) => sum + valueOf(card), 0);

export const isCard = (value: unknown): value is Card =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value < DECK_SIZE;

/** "10♥" */
export const cardLabel = (card: Card): string => `${RANKS[rankOf(card)]}${SUITS[suitOf(card)]}`;
/** "10 of hearts", for screen readers. */
export const cardName = (card: Card): string => `${RANK_NAMES[rankOf(card)]} of ${SUIT_NAMES[suitOf(card)]}`;

/** The card written "10H", "AS"... for tests and debugging. */
export function parseCard(text: string): Card {
  const rank = RANKS.indexOf(text.slice(0, -1).toUpperCase());
  const suit = "SHCD".indexOf(text.slice(-1).toUpperCase());
  if (rank < 0 || suit < 0) throw new Error(`Not a card: ${text}`);
  return suit * 13 + rank;
}

export const parseCards = (text: string): Card[] => text.split(/\s+/).filter(Boolean).map(parseCard);

export const sortBySuit = (cards: Card[]): Card[] => [...cards].sort((a, b) => a - b);
export const sortByRank = (cards: Card[]): Card[] =>
  [...cards].sort((a, b) => rankOf(a) - rankOf(b) || suitOf(a) - suitOf(b));
