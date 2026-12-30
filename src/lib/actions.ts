/**
 * The rules of gin rummy, as pure functions from a game to the next one.
 *
 * Everything is deterministic: hands are dealt from options.seed and the hand's number, so every
 * browser replaying the same turns gets the same cards. Illegal actions throw.
 */
import { cloneDeep, range } from "lodash";
import { shuffle } from "shuffle-seed";
import { Card, DECK_SIZE, valueOf } from "~/lib/cards";
import { bestArrangement, bestDefence, deadwoodOf } from "~/lib/melds";
import IGameState, {
  GameVariant,
  IAction,
  IGameOptions,
  IGameStatus,
  IHand,
  IHandResult,
  IMessage,
  IPlayer,
} from "~/lib/state";

export const HAND_SIZE = 10;
export const MAX_KNOCK = 10;
export const GIN_BONUS = 25;
export const BIG_GIN_BONUS = 31;
export const UNDERCUT_BONUS = 25;
/** The hand is void when a turn ends with this many cards (or fewer) left in the stock. */
export const DEAD_STOCK = 2;
export const TARGETS = [50, 100, 150, 250];

export const opponentOf = (index: number): number => 1 - index;

export function newGame(options: IGameOptions): IGameState {
  return {
    id: options.id,
    status: IGameStatus.LOBBY,
    options,
    players: [],
    turnsHistory: [],
    messages: [],
    createdAt: Date.now(),
    currentPlayer: 0,
    hand: null,
    results: [],
    scores: [0, 0],
    synced: false,
  };
}

export function joinGame(state: IGameState, player: IPlayer): IGameState {
  if (state.players.length >= state.options.playersCount) throw new Error("The game is full");
  const game = cloneDeep(state);
  game.players.push({ ...player, hand: [] });
  if (game.players.length === game.options.playersCount) {
    dealHand(game, shuffle([0, 1], `${game.options.seed}:dealer`)[0]);
  }
  return game;
}

/** Start playing: both seats must be taken. */
export function startGame(state: IGameState): IGameState {
  return { ...state, status: IGameStatus.ONGOING, startedAt: Date.now() };
}

export function sendMessage(state: IGameState, message: IMessage): IGameState {
  return { ...state, messages: [...state.messages, message] };
}

function dealHand(game: IGameState, dealer: number) {
  const number = game.results.length;
  const deck: Card[] = shuffle(range(DECK_SIZE), `${game.options.seed}:${number}`);
  const first = opponentOf(dealer);
  game.players[first].hand = deck.splice(0, HAND_SIZE);
  game.players[dealer].hand = deck.splice(0, HAND_SIZE);
  const upcard = deck.shift();

  game.currentPlayer = first;
  game.hand = {
    number,
    dealer,
    phase: "upcard",
    stock: deck,
    discardPile: [upcard],
    knockLimit: knockLimitFor(game.options.variant, upcard),
    passes: 0,
    stockOnly: false,
    drawn: null,
    known: [[], []],
  };
}

function knockLimitFor(variant: GameVariant, upcard: Card): number {
  switch (variant) {
    case GameVariant.OKLAHOMA:
      return valueOf(upcard);
    case GameVariant.STRAIGHT:
      return 0;
    default:
      return MAX_KNOCK;
  }
}

/** The loser of a hand deals the next one; after a void hand, the same player deals again. */
export function nextDealer(game: IGameState): number {
  const result = game.results[game.results.length - 1];
  return result.winner === null ? game.hand.dealer : opponentOf(result.winner);
}

/** Index of the player who won the match, or null while it goes on. */
export function matchWinner(game: IGameState): number | null {
  const winner = game.scores.findIndex((score) => score >= game.options.target);
  return winner < 0 ? null : winner;
}

export function isGameOver(game: IGameState): boolean {
  return matchWinner(game) !== null;
}

function check(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

/** Whether the top of the discard pile can be taken now. */
export function canDrawDiscard(hand: IHand): boolean {
  return (hand.phase === "upcard" || hand.phase === "draw") && !hand.stockOnly && hand.discardPile.length > 0;
}

/** A card taken from the discard pile can't go back on it in the same turn. */
export function canDiscard(hand: IHand, card: Card): boolean {
  return hand.phase === "discard" && !(hand.drawn?.source === "discard" && hand.drawn.card === card);
}

/** Whether the player holding `cards` (11 of them) can end the hand by discarding `card` face down. */
export function canKnock(hand: IHand, cards: Card[], card: Card): boolean {
  return canDiscard(hand, card) && deadwoodOf(cards.filter((other) => other !== card)) <= hand.knockLimit;
}

export function canBigGin(hand: IHand, cards: Card[]): boolean {
  return hand.phase === "discard" && cards.length === HAND_SIZE + 1 && deadwoodOf(cards) === 0;
}

export function commitAction(state: IGameState, action: IAction): IGameState {
  const game = cloneDeep(state);
  applyAction(game, action);
  return game;
}

/** Apply an action to `game`, in place: commitAction is the copying version. */
export function applyAction(game: IGameState, action: IAction): void {
  const { hand } = game;
  check(!!hand, "The players are not seated yet");
  check(!isGameOver(game), "The match is over");

  if (action.action === "deal") {
    check(hand.phase === "over", "The hand is not over");
    check(action.from === nextDealer(game), "Not this player's deal");
    dealHand(game, action.from);
    game.turnsHistory.push({ action });
    return;
  }

  const player = game.currentPlayer;
  check(hand.phase !== "over", "The hand is over");
  check(action.from === player, "Not this player's turn");
  const cards = game.players[player].hand;

  switch (action.action) {
    case "pass":
      check(hand.phase === "upcard", "Only the first upcard can be passed");
      hand.passes++;
      if (hand.passes === 2) {
        hand.phase = "draw";
        hand.stockOnly = true;
      }
      game.currentPlayer = opponentOf(player);
      break;

    case "draw": {
      if (action.source === "discard") {
        check(canDrawDiscard(hand), "The discard pile can't be drawn from");
      } else {
        check(action.source === "stock" && hand.phase === "draw", "The stock can't be drawn from");
      }
      const card = action.source === "discard" ? hand.discardPile.pop() : hand.stock.pop();
      if (action.source === "discard") hand.known[player].push(card);
      cards.push(card);
      hand.drawn = { card, source: action.source };
      hand.stockOnly = false;
      hand.phase = "discard";
      break;
    }

    case "discard":
      check(cards.includes(action.card), "The player doesn't hold this card");
      check(canDiscard(hand, action.card), "This card can't be discarded");
      putDown(game, player, action.card);
      if (hand.stock.length <= DEAD_STOCK) {
        endHand(game, { type: "void", knocker: null, winner: null, points: 0 });
      } else {
        hand.phase = "draw";
        game.currentPlayer = opponentOf(player);
      }
      break;

    case "knock":
      check(cards.includes(action.card), "The player doesn't hold this card");
      check(canKnock(hand, cards, action.card), "The player can't knock");
      putDown(game, player, action.card);
      endHand(game, scoreKnock(game, player));
      break;

    case "bigGin":
      check(canBigGin(hand, cards), "Not a big gin");
      endHand(game, scoreKnock(game, player));
      break;

    default:
      throw new Error("Unknown action");
  }

  game.turnsHistory.push({ action });
}

function putDown(game: IGameState, player: number, card: Card) {
  const { hand } = game;
  game.players[player].hand = game.players[player].hand.filter((other) => other !== card);
  hand.known[player] = hand.known[player].filter((other) => other !== card);
  hand.discardPile.push(card);
}

function endHand(game: IGameState, result: Omit<IHandResult, "number">) {
  game.hand.phase = "over";
  game.hand.drawn = null;
  game.results.push({ number: game.hand.number, ...result });
  if (result.winner !== null) {
    game.scores[result.winner] += result.points;
  }
}

function scoreKnock(game: IGameState, knocker: number): Omit<IHandResult, "number"> {
  const defender = opponentOf(knocker);
  const cards = game.players[knocker].hand;
  const knockerCards = bestArrangement(cards);

  if (knockerCards.value === 0) {
    // Nothing can be laid off against gin.
    const defenderCards = bestDefence(game.players[defender].hand, []);
    const big = cards.length > HAND_SIZE;
    return {
      type: big ? "bigGin" : "gin",
      knocker,
      winner: knocker,
      points: defenderCards.value + (big ? BIG_GIN_BONUS : GIN_BONUS),
      knockerCards,
      defenderCards,
    };
  }

  const defenderCards = bestDefence(game.players[defender].hand, knockerCards.melds);
  const difference = defenderCards.value - knockerCards.value;
  return difference > 0
    ? { type: "knock", knocker, winner: knocker, points: difference, knockerCards, defenderCards }
    : { type: "undercut", knocker, winner: defender, points: UNDERCUT_BONUS - difference, knockerCards, defenderCards };
}
