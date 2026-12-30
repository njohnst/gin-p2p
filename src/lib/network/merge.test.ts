import { describe, expect, it } from "vitest";
import { isGameOver, joinGame, nextDealer, sendMessage, startGame } from "~/lib/actions";
import { play } from "~/lib/ai";
import IGameState, { IGameStatus } from "~/lib/state";
import { toDocument } from "./document";
import { mergeGame } from "./merge";
import { lobbyGame, move, startedGame } from "./testing";

const join = (game: IGameState, id: string) => joinGame(game, { id, name: id.toUpperCase(), bot: false });

function merged(base: IGameState, current: IGameState, proposed: IGameState) {
  const result = mergeGame(base, current, proposed, { now: () => 9999 });
  if (result.ok === false) throw new Error(result.reason);
  return result;
}

const refusal = (base: IGameState, current: IGameState, proposed: IGameState) => {
  const result = mergeGame(base, current, proposed);
  return result.ok === false ? result.reason : null;
};

describe("moves", () => {
  const base = startedGame(["a", "b"]);

  it("applies a move made on the current state", () => {
    const { game, changed } = merged(base, base, move(base));
    expect(changed).toBe(true);
    expect(game.turnsHistory).toHaveLength(1);
  });

  it("ignores a move that was already applied, even when more followed", () => {
    const once = move(base);
    expect(merged(base, once, once).changed).toBe(false);
    expect(merged(base, move(once), once).changed).toBe(false);
  });

  it("refuses a different move for the same turn", () => {
    expect(refusal(base, move(base, "first"), move(base, "other"))).toBe("turn-conflict");
  });

  it("never takes moves back, nor rewrites them", () => {
    const later = move(move(base));
    expect(refusal(later, later, move(base))).toBe("turn-conflict");
    expect(refusal(later, later, move(move(base, "other")))).toBe("turn-conflict");
  });

  it("refuses illegal moves", () => {
    const illegal = {
      ...base,
      turnsHistory: [{ action: { action: "draw", from: base.currentPlayer, source: "stock" } }],
    };
    expect(refusal(base, base, illegal as IGameState)).toBe("invalid");
  });

  it("deals the next hand once when both players ask for it", () => {
    let over = startedGame(["a", "b"]);
    while (over.hand.phase !== "over") over = play(over);
    const dealt = play(over);
    expect(dealt.turnsHistory[dealt.turnsHistory.length - 1].action).toEqual({
      action: "deal",
      from: nextDealer(over),
    });
    expect(merged(over, dealt, dealt).changed).toBe(false);
    // Even once the other player has moved on.
    expect(merged(over, move(dealt), dealt).changed).toBe(false);
  });

  it("ends the match with the winning move, whatever status the writer sent", () => {
    let game = startedGame(["a", "b"]);
    let previous = game;
    while (!isGameOver(game)) {
      previous = game;
      game = play(game);
    }
    expect(game.status).toBe(IGameStatus.ONGOING);
    expect(merged(previous, previous, game).game).toMatchObject({ status: IGameStatus.OVER, endedAt: 9999 });
    // And can't be declared over before that.
    const claimed = { ...move(base), status: IGameStatus.OVER };
    expect(merged(base, base, claimed).game.status).toBe(IGameStatus.ONGOING);
  });
});

describe("players", () => {
  it("joins and starts in one write", () => {
    const base = join(lobbyGame(), "a");
    const { game } = merged(base, base, startGame(join(base, "b")));
    expect(game.players.map((player) => player.id)).toEqual(["a", "b"]);
    expect(game.status).toBe(IGameStatus.ONGOING);
  });

  it("refuses a third player, in the lobby and later", () => {
    const base = join(lobbyGame(), "a");
    const full = join(base, "b");
    expect(refusal(base, full, join(base, "c"))).toBe("game-full");
    expect(refusal(base, startGame(full), join(base, "c"))).toBe("game-started");
  });

  it("does not let a seat become a bot during the match", () => {
    const base = startedGame(["a", "b"]);
    const proposed = { ...base, players: base.players.map((player) => ({ ...player, bot: true })) };
    expect(merged(base, base, proposed).game.players.map((player) => player.bot)).toEqual([false, false]);
  });
});

describe("everything else", () => {
  it("keeps concurrent messages and moves", () => {
    const base = startedGame(["a", "b"]);
    const chatted = sendMessage(base, { id: "m", content: "hi", from: 0 });
    const { game } = merged(base, move(base), chatted);
    expect(game.turnsHistory).toHaveLength(1);
    expect(game.messages).toHaveLength(1);
  });

  it("keeps the first rematch", () => {
    const base = startedGame(["a", "b"]);
    const { game, changed } = merged(base, { ...base, nextGameId: "One" }, { ...base, nextGameId: "Two" });
    expect([game.nextGameId, changed]).toEqual(["One", false]);
  });

  it("refuses writes for another game", () => {
    const base = startedGame(["a", "b"]);
    expect(refusal(base, base, { ...base, id: "Other" })).toBe("wrong-game");
  });

  it("does not modify its inputs", () => {
    const base = startedGame(["a", "b"]);
    const before = JSON.stringify(toDocument(base));
    merged(base, base, move(base));
    expect(JSON.stringify(toDocument(base))).toBe(before);
  });
});
