import { describe, expect, it } from "vitest";
import { createMatch, joinMatch, MatchSetup, rematch } from "./matches";
import { toDocument, tryMaterialize } from "./network/document";
import { isGameDocument } from "./network/protocol";
import { GameMode, GameVariant, IGameStatus } from "./state";

const setup: MatchSetup = {
  mode: GameMode.NETWORK,
  variant: GameVariant.CLASSIC,
  target: 100,
  private: true,
  playerId: "me",
  name: " Ann ",
};

describe("matches", () => {
  it("waits for an opponent online, and starts when they join", () => {
    const game = createMatch(setup);
    expect(game.status).toBe(IGameStatus.LOBBY);
    expect(game.players.map((player) => player.name)).toEqual(["Ann"]);
    const joined = joinMatch(game, "you", "Bob");
    expect(joined.status).toBe(IGameStatus.ONGOING);
    expect(joined.hand.phase).toBe("upcard");
  });

  it("starts right away against the computer and on a shared device", () => {
    const solo = createMatch({ ...setup, mode: GameMode.SOLO });
    expect(solo.players.map((player) => player.bot)).toEqual([false, true]);
    const shared = createMatch({ ...setup, mode: GameMode.PASS_AND_PLAY, otherName: "Bob" });
    expect([solo.status, shared.status]).toEqual([IGameStatus.ONGOING, IGameStatus.ONGOING]);
  });

  it("makes documents the network accepts, rematches included", () => {
    const game = joinMatch(createMatch(setup), "you", "Bob");
    const next = rematch(game);
    expect(next.id).not.toBe(game.id);
    expect(next.options.seed).not.toBe(game.options.seed);
    expect(next.players.map((player) => player.id)).toEqual(["me", "you"]);
    [createMatch(setup), game, next].forEach((state) => {
      const document = JSON.parse(JSON.stringify(toDocument(state)));
      expect(isGameDocument(document)).toBe(true);
      expect(tryMaterialize(document)).not.toBeNull();
    });
  });
});
