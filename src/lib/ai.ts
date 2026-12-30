/**
 * The computer player. It only uses what a person in its seat would know: its own cards, the
 * discard pile, and which cards the opponent took from it. Never the stock or the opponent's hand.
 *
 * It must stay deterministic: two browsers may both play its turn while the game changes hosts,
 * and identical moves are merged into one (~/lib/network/merge).
 */
import { canBigGin, canDiscard, canDrawDiscard, commitAction, nextDealer, opponentOf } from "~/lib/actions";
import { Card, DECK_SIZE, rankOf, suitOf, valueOf } from "~/lib/cards";
import { bestArrangement, deadwoodOf } from "~/lib/melds";
import IGameState, { IAction } from "~/lib/state";

/** Everything the bot may look at. */
interface View {
  cards: Card[];
  /** Cards that can't be drawn any more: its own, the discard pile, and the opponent's known ones. */
  seen: Set<Card>;
  opponentKnown: Card[];
}

const without = (cards: Card[], card: Card) => cards.filter((other) => other !== card);

function viewOf(game: IGameState): View {
  const cards = game.players[game.currentPlayer].hand;
  const opponentKnown = game.hand.known[opponentOf(game.currentPlayer)];
  return { cards, opponentKnown, seen: new Set([...cards, ...game.hand.discardPile, ...opponentKnown]) };
}

/** Deadwood after the best legal discard, once `card` has been picked up from the discard pile. */
function deadwoodWith(cards: Card[], card: Card): number {
  return Math.min(...cards.map((discarded) => deadwoodOf([...without(cards, discarded), card])));
}

/** Total deadwood that the unseen cards, drawn one at a time, would take off this hand. */
function potential(cards: Card[], seen: Set<Card>): number {
  const { deadwood, value } = bestArrangement(cards);
  let total = 0;
  for (let card = 0; card < DECK_SIZE; card++) {
    if (seen.has(card)) continue;
    // Only cards next to a loose one, or matching it, can complete a meld with it.
    const useful = deadwood.some(
      (loose) => rankOf(loose) === rankOf(card) || (suitOf(loose) === suitOf(card) && Math.abs(loose - card) <= 2)
    );
    if (useful) total += Math.max(0, value - bestArrangement([...cards, card]).value);
  }
  return total;
}

/** How likely the opponent is to want this card (0: useless to them, as far as anyone can tell). */
function danger(card: Card, view: View): number {
  const matches = (other: Card) =>
    rankOf(other) === rankOf(card) || (suitOf(other) === suitOf(card) && Math.abs(other - card) <= 2);
  const wanted = view.opponentKnown.filter(matches).length;
  let partners = 0;
  for (let other = 0; other < DECK_SIZE; other++) {
    if (other !== card && !view.seen.has(other) && matches(other)) partners++;
  }
  return wanted * 4 + partners * 0.4;
}

function chooseDiscard(game: IGameState): Card {
  const view = viewOf(game);
  let best: Card = null;
  let bestScore = Infinity;
  view.cards
    .filter((card) => canDiscard(game.hand, card))
    .forEach((card) => {
      const left = without(view.cards, card);
      const score = deadwoodOf(left) - potential(left, view.seen) * 0.12 + danger(card, view);
      // Ties: get rid of the most expensive card.
      if (score < bestScore || (score === bestScore && valueOf(card) > valueOf(best))) {
        best = card;
        bestScore = score;
      }
    });
  return best;
}

function wantsDiscard(game: IGameState): boolean {
  if (!canDrawDiscard(game.hand)) return false;
  const { cards } = viewOf(game);
  const card = game.hand.discardPile[game.hand.discardPile.length - 1];
  const now = deadwoodOf(cards);
  const after = deadwoodWith(cards, card);
  const melded = bestArrangement([...cards, card]).melds.some((meld) => meld.includes(card));
  // Taking a card shows it to the opponent: only for a meld, or to be able to knock.
  return after < now && (melded || (after <= game.hand.knockLimit && now > game.hand.knockLimit));
}

export function chooseAction(game: IGameState): IAction {
  const { hand, currentPlayer: from } = game;

  switch (hand.phase) {
    case "over":
      return { action: "deal", from: nextDealer(game) };
    case "upcard":
      return wantsDiscard(game) ? { action: "draw", from, source: "discard" } : { action: "pass", from };
    case "draw":
      return { action: "draw", from, source: wantsDiscard(game) ? "discard" : "stock" };
  }

  const { cards } = viewOf(game);
  if (canBigGin(hand, cards)) return { action: "bigGin", from };

  const options = cards
    .filter((card) => canDiscard(hand, card))
    .map((card) => ({ card, deadwood: deadwoodOf(without(cards, card)) }))
    .sort((a, b) => a.deadwood - b.deadwood || valueOf(b.card) - valueOf(a.card));
  const [knock] = options;
  // Late in the hand the opponent has little deadwood left: a high knock invites an undercut.
  const late = hand.discardPile.length > 14;
  if (knock.deadwood === 0 || (knock.deadwood <= hand.knockLimit && (!late || knock.deadwood <= 6))) {
    return { action: "knock", from, card: knock.card };
  }

  return { action: "discard", from, card: chooseDiscard(game) };
}

/** Play one action for the current player. */
export function play(game: IGameState): IGameState {
  return commitAction(game, chooseAction(game));
}
