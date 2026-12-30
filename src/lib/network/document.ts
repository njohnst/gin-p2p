/**
 * The replicated game document and how it maps to and from IGameState.
 *
 * Peers replicate the options, players, turnsHistory, messages, status, timestamps and
 * nextGameId. Everything else (cards, scores, whose turn it is...) is rebuilt deterministically
 * with rebuildGame, the deck coming from options.seed.
 *
 * Documents are JSON-normalised (no undefined/null optional fields, turns
 * reduced to the action fields that matter) so that two peers producing the
 * same game produce deep-equal documents.
 */
import { cloneDeep, omit, pick } from "lodash";
import { isGameOver } from "~/lib/actions";
import IGameState, { GameMode, IGameOptions, IGameStatus, IMessage, IPlayer, ITurn, rebuildGame } from "~/lib/state";
import { PublicGame } from "./types";

export interface GameDocument {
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
}

/** The action fields a turn is replayed from. */
const ACTION_FIELDS = ["action", "from", "source", "card"];
/** Player fields that are rebuilt from the join order and the deck. */
const DERIVED_PLAYER_FIELDS = ["hand"];
const OPTIONAL_FIELDS = ["startedAt", "endedAt", "nextGameId"] as const;

function jsonClone<T>(value: T, fallback: T): T {
  if (value === undefined) {
    return fallback;
  }
  return JSON.parse(JSON.stringify(value));
}

/** Drop keys whose value is null or undefined (shallow). */
function withoutEmptyFields<T>(value: T): T {
  const result = {} as T;
  Object.keys(value).forEach((key) => {
    if (value[key] !== null && value[key] !== undefined) {
      result[key] = value[key];
    }
  });
  return result;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The replicated part of a game, JSON-normalised. Accepts a full IGameState
 * (as the UI passes to updateGame) or a document.
 * Idempotent.
 */
export function toDocument(game: Partial<IGameState> | GameDocument): GameDocument {
  const source = (game || {}) as Partial<IGameState>;

  const doc: GameDocument = {
    id: source.id,
    status: source.status,
    options: jsonClone(source.options, {} as IGameOptions),
    players: (source.players || []).filter(isPlainObject).map((player) => {
      return withoutEmptyFields(jsonClone(omit(player, DERIVED_PLAYER_FIELDS) as IPlayer, {} as IPlayer));
    }),
    turnsHistory: (source.turnsHistory || []).filter(isPlainObject).map((turn) => {
      const action = isPlainObject(turn.action) ? pick(turn.action, ACTION_FIELDS) : {};
      return ({ action: withoutEmptyFields(jsonClone(action, {})) } as unknown) as ITurn;
    }),
    messages: jsonClone(source.messages || [], []),
    createdAt: source.createdAt,
  };

  OPTIONAL_FIELDS.forEach((field) => {
    ((doc as unknown) as Record<string, unknown>)[field] = cloneDeep(source[field]);
  });

  // Same shape whether the document went through JSON or not.
  return withoutEmptyFields(doc);
}

/** Games against the computer and pass & play games live in one browser and never touch the network. */
export function isLocalGame(doc: Pick<GameDocument, "options"> | null | undefined): boolean {
  const options = doc?.options;
  return !!options && (options.gameMode === GameMode.PASS_AND_PLAY || options.gameMode === GameMode.SOLO);
}

/** Rebuild the full game state from a document, replaying the joins and turns on the seeded deck. */
export function materialize(doc: GameDocument): IGameState {
  const game = rebuildGame(cloneDeep(doc));

  game.synced = true;

  return game;
}

/**
 * materialize() for untrusted documents: null when the document cannot be rebuilt (an illegal
 * move, more players than seats) or contradicts itself (turns in the lobby, a status that
 * doesn't follow from the scores).
 */
export function tryMaterialize(doc: GameDocument): IGameState | null {
  try {
    const game = materialize(doc);
    const full = game.players.length === game.options.playersCount;
    if (new Set(game.players.map((player) => player.id)).size !== game.players.length) return null;
    if (game.status === IGameStatus.LOBBY ? game.turnsHistory.length > 0 : !full) return null;
    if (isGameOver(game) !== (game.status === IGameStatus.OVER)) return null;
    return game;
  } catch {
    return null;
  }
}

/** The replica version a delivered game was rebuilt from. */
export interface SourceVersion {
  gameId: string;
  version: number;
  author: string;
}

/**
 * Games delivered to the UI carry the replica version they were rebuilt
 * from, under a symbol key: it survives the spreads and cloneDeep the UI uses
 * to derive the next state (joinGame, commitAction, sendMessage, ...) but not
 * JSON, so it never reaches documents or the wire. updateGame uses it as the
 * write's base: what the player actually saw, even when the replica moved on
 * before the UI re-rendered.
 */
export const SOURCE_VERSION: unique symbol = Symbol.for("ginrummy.network.sourceVersion") as never;

export function stampSource(game: IGameState, source: SourceVersion): IGameState {
  ((game as unknown) as Record<symbol, SourceVersion>)[SOURCE_VERSION] = { ...source };
  return game;
}

export function sourceOf(game: unknown): SourceVersion | null {
  if (!game || typeof game !== "object") return null;
  const source = (game as Record<symbol, unknown>)[SOURCE_VERSION] as SourceVersion | undefined;
  if (
    !source ||
    typeof source.gameId !== "string" ||
    typeof source.version !== "number" ||
    typeof source.author !== "string"
  ) {
    return null;
  }
  return source;
}

/** Lobby summary announced on the public room list. */
export function publicSummary(doc: GameDocument): PublicGame {
  return {
    id: doc.id,
    playersNames: doc.players.map((player) => player.name),
    playersCount: doc.options.playersCount,
    variant: doc.options.variant,
    target: doc.options.target,
    createdAt: doc.createdAt,
  };
}

/** Whether the game should be listed on "Join a room" (when this tab is its authority). */
export function isPubliclyListed(doc: GameDocument): boolean {
  return (
    !isLocalGame(doc) &&
    !doc.options.private &&
    doc.status === IGameStatus.LOBBY &&
    doc.players.length < doc.options.playersCount
  );
}
