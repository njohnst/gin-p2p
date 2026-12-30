import { applyAction, joinGame, newGame } from "./actions";
import { Card } from "./cards";
import { ID } from "./id";
import { Arrangement, Defence } from "./melds";

/**
 * A match: hands of gin rummy played until someone reaches the target score.
 *
 * Only the fields of GameDocument (~/lib/network/document) are stored and sent to the other
 * player; the cards, scores and turn are rebuilt by replaying turnsHistory on the seeded deck.
 */
export default interface IGameState {
  id: string;
  status: IGameStatus;
  options: IGameOptions;
  players: IPlayer[];
  turnsHistory: ITurn[];
  messages: IMessage[];
  createdAt: number;
  startedAt?: number;
  endedAt?: number;
  nextGameId?: string;

  // Derived
  /** Index of the player to act. Meaningless while `hand.phase` is "over". */
  currentPlayer: number;
  /** The hand being played; null until both players are seated. */
  hand: IHand | null;
  /** Finished hands, including the current one once it is over. */
  results: IHandResult[];
  scores: number[];
  synced: boolean;
}

export enum IGameStatus {
  LOBBY = "lobby",
  ONGOING = "ongoing",
  OVER = "over",
}

export enum GameMode {
  /** Two browsers, peer to peer. */
  NETWORK = "network",
  /** Against the computer, in this browser only. */
  SOLO = "solo",
  /** Two people sharing one device. */
  PASS_AND_PLAY = "pass_and_play",
}

export enum GameVariant {
  /** Knock with 10 or less. */
  CLASSIC = "classic",
  /** Knock with the value of the first upcard or less. */
  OKLAHOMA = "oklahoma",
  /** No knocking: only gin ends a hand. */
  STRAIGHT = "straight",
}

export interface IGameOptions {
  id: string;
  playersCount: 2;
  variant: GameVariant;
  /** Points that win the match. */
  target: number;
  gameMode: GameMode;
  seed: string;
  private: boolean;
}

export interface IPlayer {
  id: string;
  name: string;
  bot: boolean;
  reaction?: string;
  notified?: boolean;
  /** Derived. */
  hand?: Card[];
}

/**
 * upcard  - the players are offered the first upcard, non-dealer first: take it or pass.
 * draw    - draw from the stock or the discard pile.
 * discard - discard, knock or go gin.
 * over    - the hand has been scored; the next one can be dealt.
 */
export type IPhase = "upcard" | "draw" | "discard" | "over";

export interface IHand {
  number: number;
  dealer: number;
  phase: IPhase;
  /** Drawn from the end. */
  stock: Card[];
  /** The top is the last one. */
  discardPile: Card[];
  /** Most deadwood a player may knock with. */
  knockLimit: number;
  passes: number;
  /** Both players passed the upcard: the next draw must come from the stock. */
  stockOnly: boolean;
  /** What the current player just drew, during "discard". */
  drawn: { card: Card; source: DrawSource } | null;
  /** Cards each player took from the discard pile and still holds: public knowledge. */
  known: Card[][];
}

export type HandResultType = "gin" | "bigGin" | "knock" | "undercut" | "void";

export interface IHandResult {
  number: number;
  type: HandResultType;
  /** null for a void hand. */
  knocker: number | null;
  winner: number | null;
  points: number;
  knockerCards?: Arrangement;
  defenderCards?: Defence;
}

export type DrawSource = "stock" | "discard";

export type IAction =
  | { action: "pass"; from: number }
  | { action: "draw"; from: number; source: DrawSource }
  | { action: "discard"; from: number; card: Card }
  | { action: "knock"; from: number; card: Card }
  | { action: "bigGin"; from: number }
  /** Deal the next hand. `from` is its dealer, whoever asked: both players asking is one deal. */
  | { action: "deal"; from: number };

export interface ITurn {
  action: IAction;
}

export interface IMessage {
  id: ID;
  content: string;
  from: number;
}

/** Rebuild the full state from its stored part. Throws if a turn is not legal. */
export function rebuildGame(state: Partial<IGameState>): IGameState {
  let game = newGame(state.options);
  state.players.forEach((player) => {
    game = joinGame(game, player);
  });
  state.turnsHistory.forEach((turn) => applyAction(game, { ...turn.action }));

  game.messages = state.messages;
  game.status = state.status;
  game.createdAt = state.createdAt;
  if (state.startedAt != null) game.startedAt = state.startedAt;
  if (state.endedAt != null) game.endedAt = state.endedAt;
  if (state.nextGameId != null) game.nextGameId = state.nextGameId;

  return game;
}
