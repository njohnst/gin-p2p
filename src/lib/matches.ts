/** Setting matches up: what the new game page, the lobby and "Play again" create. */
import { joinGame, newGame, startGame } from "~/lib/actions";
import { generateShuffleSeed, readableUniqueId, uniqueId } from "~/lib/id";
import IGameState, { GameMode, GameVariant, IPlayer } from "~/lib/state";

export const BOT_NAME = "Computer";
export const NAME_KEY = "ginrummy.name";
export const MAX_NAME_LENGTH = 24;

export interface MatchSetup {
  mode: GameMode;
  variant: GameVariant;
  target: number;
  /** Not listed on the Join page. */
  private: boolean;
  playerId: string;
  name: string;
  /** Pass & play: who sits on the other side. */
  otherName?: string;
}

const person = (id: string, name: string): IPlayer => ({ id, name: name.trim().slice(0, MAX_NAME_LENGTH), bot: false });

/** A new match with its creator seated: ready to play, or waiting for an opponent to join. */
export function createMatch(setup: MatchSetup): IGameState {
  const game = joinGame(
    newGame({
      id: readableUniqueId(),
      playersCount: 2,
      variant: setup.variant,
      target: setup.target,
      gameMode: setup.mode,
      seed: generateShuffleSeed(),
      private: setup.private,
    }),
    person(setup.playerId, setup.name)
  );

  switch (setup.mode) {
    case GameMode.SOLO:
      return startGame(joinGame(game, { id: uniqueId(), name: BOT_NAME, bot: true }));
    case GameMode.PASS_AND_PLAY:
      return startGame(joinGame(game, person(uniqueId(), setup.otherName)));
    default:
      return game;
  }
}

/** Take the free seat, which starts the match. */
export function joinMatch(game: IGameState, playerId: string, name: string): IGameState {
  return startGame(joinGame(game, person(playerId, name)));
}

/** The same players and rules, with new cards. */
export function rematch(game: IGameState): IGameState {
  const next = newGame({ ...game.options, id: readableUniqueId(), seed: generateShuffleSeed() });
  return startGame(game.players.reduce((state, { id, name, bot }) => joinGame(state, { id, name, bot }), next));
}

export function loadName(): string {
  try {
    return localStorage.getItem(NAME_KEY) || "";
  } catch {
    return "";
  }
}

export function saveName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name.trim());
  } catch {
    // Asked again next time.
  }
}
