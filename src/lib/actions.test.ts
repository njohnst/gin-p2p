import { describe, expect, it } from "vitest";
import {
  BIG_GIN_BONUS,
  canDiscard,
  canKnock,
  commitAction,
  GIN_BONUS,
  isGameOver,
  joinGame,
  matchWinner,
  newGame,
  nextDealer,
  opponentOf,
  startGame,
  UNDERCUT_BONUS,
} from "./actions";
import { play } from "./ai";
import { DECK_SIZE, parseCard, parseCards } from "./cards";
import IGameState, { GameMode, GameVariant, IGameOptions, IHandResult, rebuildGame } from "./state";

const c = parseCards;

function match(options: Partial<IGameOptions> = {}): IGameState {
  const game = newGame({
    id: "Test",
    playersCount: 2,
    variant: GameVariant.CLASSIC,
    target: 100,
    gameMode: GameMode.NETWORK,
    seed: "seed",
    private: true,
    ...options,
  });
  return startGame(joinGame(joinGame(game, { id: "a", name: "A", bot: true }), { id: "b", name: "B", bot: true }));
}

/** Player 0 holds `mine` (11 cards) and must discard; player 1 holds `theirs`. */
function table(mine: string, theirs: string, options: Partial<IGameOptions> = {}): IGameState {
  const game = match(options);
  game.players[0].hand = c(mine);
  game.players[1].hand = c(theirs);
  game.currentPlayer = 0;
  game.hand.phase = "discard";
  return game;
}

const lastResult = (game: IGameState): IHandResult => game.results[game.results.length - 1];
const allCards = (game: IGameState) => [
  ...game.players[0].hand,
  ...game.players[1].hand,
  ...game.hand.stock,
  ...game.hand.discardPile,
];

describe("dealing", () => {
  it("deals ten cards each and an upcard, and lets the non-dealer start", () => {
    const game = match();
    expect(game.players.map((player) => player.hand.length)).toEqual([10, 10]);
    expect(game.hand.stock).toHaveLength(31);
    expect(new Set(allCards(game)).size).toBe(DECK_SIZE);
    expect(game.currentPlayer).toBe(opponentOf(game.hand.dealer));
    expect(game.hand.phase).toBe("upcard");
  });

  it("depends on the seed only", () => {
    expect(allCards(match())).toEqual(allCards(match()));
    expect(allCards(match())).not.toEqual(allCards(match({ seed: "other" })));
  });
});

describe("the first upcard", () => {
  it("goes to the dealer when passed, then the non-dealer draws from the stock", () => {
    const game = match();
    const first = game.currentPlayer;
    const passed = commitAction(game, { action: "pass", from: first });
    expect(passed.currentPlayer).toBe(game.hand.dealer);

    const refused = commitAction(passed, { action: "pass", from: opponentOf(first) });
    expect(refused.currentPlayer).toBe(first);
    expect(() => commitAction(refused, { action: "draw", from: first, source: "discard" })).toThrow();
    expect(() => commitAction(refused, { action: "pass", from: first })).toThrow();
    expect(commitAction(refused, { action: "draw", from: first, source: "stock" }).hand.phase).toBe("discard");
  });

  it("can't be replaced by a stock draw", () => {
    const game = match();
    expect(() => commitAction(game, { action: "draw", from: game.currentPlayer, source: "stock" })).toThrow();
  });
});

describe("turns", () => {
  it("does not allow discarding the card just taken from the discard pile", () => {
    const game = match();
    const from = game.currentPlayer;
    const [upcard] = game.hand.discardPile;
    const drawn = commitAction(game, { action: "draw", from, source: "discard" });
    expect(canDiscard(drawn.hand, upcard)).toBe(false);
    expect(() => commitAction(drawn, { action: "discard", from, card: upcard })).toThrow();
    expect(drawn.hand.known[from]).toEqual([upcard]);

    const next = commitAction(drawn, { action: "discard", from, card: drawn.players[from].hand[0] });
    expect(next.currentPlayer).toBe(opponentOf(from));
    expect(next.players[from].hand).toHaveLength(10);
  });

  it("refuses moves out of turn, and cards not held", () => {
    const game = table("AS 2S 3S 4H 5H 6H 7C 8C 9C KD KH", "2D 4D 6D 8D 10D QD 2H 8H QS JC");
    expect(() => commitAction(game, { action: "discard", from: 1, card: parseCard("2D") })).toThrow();
    expect(() => commitAction(game, { action: "discard", from: 0, card: parseCard("2D") })).toThrow();
  });

  it("does not modify the state it is given", () => {
    const game = match();
    const before = JSON.stringify(game);
    commitAction(game, { action: "pass", from: game.currentPlayer });
    expect(JSON.stringify(game)).toBe(before);
  });

  it("voids the hand when two cards are left in the stock, and the same player deals again", () => {
    const game = table("AS 2S 3S 4H 5H 6H 7C 8C 9C KD KH", "2D 4D 6D 8D 10D QD 2H 8H QS JC");
    game.hand.stock = c("3C 4C");
    const over = commitAction(game, { action: "discard", from: 0, card: parseCard("KD") });
    expect(over.hand.phase).toBe("over");
    expect(lastResult(over)).toMatchObject({ type: "void", winner: null, points: 0 });
    expect(over.scores).toEqual([0, 0]);
    expect(nextDealer(over)).toBe(game.hand.dealer);
  });
});

describe("ending a hand", () => {
  // Nine melded cards.
  const MELDED = "AS 2S 3S 4H 5H 6H 7C 8C 9C";
  // 2 + 4 + 6 + 8 + 10 + 10 + 2 + 8 + 10 + 10 = 70, nothing to lay off on MELDED but nothing melded.
  const LOOSE = "2D 4D 6D 8D 10D QD 2H 8H QS JC";

  it("scores a knock: the difference in deadwood", () => {
    const over = commitAction(table(`${MELDED} 5D KH`, LOOSE), { action: "knock", from: 0, card: parseCard("KH") });
    expect(lastResult(over)).toMatchObject({ type: "knock", knocker: 0, winner: 0, points: 65 });
    expect(over.scores).toEqual([65, 0]);
    // The loser deals.
    expect(nextDealer(over)).toBe(1);
  });

  it("lets the defender lay off", () => {
    // 4S goes on the spades, 10C and JC on the clubs.
    const over = commitAction(table(`${MELDED} 5D KH`, "4S 10C JC 2D 6D 8D 10D QD 2H QS"), {
      action: "knock",
      from: 0,
      card: parseCard("KH"),
    });
    expect(lastResult(over).defenderCards.layOffs).toHaveLength(3);
    expect(lastResult(over).points).toBe(2 + 6 + 8 + 10 + 10 + 2 + 10 - 5);
  });

  it("gives the undercut bonus to a defender with as little deadwood, ties included", () => {
    const over = commitAction(table(`${MELDED} 5D KH`, "JS QS KS 8D 9D 10D 3H 3D 3C 5C"), {
      action: "knock",
      from: 0,
      card: parseCard("KH"),
    });
    expect(lastResult(over)).toMatchObject({ type: "undercut", winner: 1, points: UNDERCUT_BONUS });
    expect(nextDealer(over)).toBe(0);
  });

  it("scores gin, without lay-offs", () => {
    const over = commitAction(table(`${MELDED} 10C KH`, "4S JC 2D 6D 8D 10D QD 2H QS KD"), {
      action: "knock",
      from: 0,
      card: parseCard("KH"),
    });
    expect(lastResult(over)).toMatchObject({
      type: "gin",
      points: 4 + 10 + 2 + 6 + 8 + 10 + 10 + 2 + 10 + 10 + GIN_BONUS,
    });
    expect(lastResult(over).defenderCards.layOffs).toEqual([]);
  });

  it("scores big gin with all eleven cards melded", () => {
    const game = table(`${MELDED} 10C JC`, "2D 4D 6D 8D 10D QD 2H 8H QS KD");
    const over = commitAction(game, { action: "bigGin", from: 0 });
    expect(lastResult(over)).toMatchObject({ type: "bigGin", points: 70 + BIG_GIN_BONUS });
    expect(() => commitAction(table(`${MELDED} 10C KH`, LOOSE), { action: "bigGin", from: 0 })).toThrow();
  });

  it("limits knocking to 10, to the upcard in Oklahoma, and to gin in straight gin", () => {
    const hand = c(`${MELDED} 6D KH`);
    const king = parseCard("KH");
    const classic = table(`${MELDED} 6D KH`, LOOSE);
    expect(canKnock(classic.hand, hand, king)).toBe(true);
    expect(canKnock(classic.hand, hand, parseCard("AS"))).toBe(false);

    const oklahoma = table(`${MELDED} 6D KH`, LOOSE, { variant: GameVariant.OKLAHOMA });
    expect(oklahoma.hand.knockLimit).toBeGreaterThan(0);
    oklahoma.hand.knockLimit = 5;
    expect(canKnock(oklahoma.hand, hand, king)).toBe(false);

    const straight = table(`${MELDED} AD KH`, LOOSE, { variant: GameVariant.STRAIGHT });
    expect(canKnock(straight.hand, c(`${MELDED} AD KH`), king)).toBe(false);
    expect(canKnock(straight.hand, c(`${MELDED} 10C KH`), king)).toBe(true);
  });

  it("does not let the opponent be dealt out of order", () => {
    const over = commitAction(table(`${MELDED} 5D KH`, LOOSE), { action: "knock", from: 0, card: parseCard("KH") });
    expect(() => commitAction(over, { action: "deal", from: 0 })).toThrow();
    const dealt = commitAction(over, { action: "deal", from: 1 });
    expect(dealt.hand).toMatchObject({ number: 1, dealer: 1, phase: "upcard" });
    expect(dealt.currentPlayer).toBe(0);
    expect(new Set(allCards(dealt)).size).toBe(DECK_SIZE);
  });
});

describe("a whole match between computer players", () => {
  const variants = [GameVariant.CLASSIC, GameVariant.OKLAHOMA, GameVariant.STRAIGHT];

  it.each(variants)("is legal, ends, and replays to the same state (%s)", (variant) => {
    for (let seed = 0; seed < 4; seed++) {
      let game = match({ variant, seed: `match-${seed}` });
      while (!isGameOver(game)) {
        game = play(game);
        const melded = lastResult(game)?.type === "bigGin" && game.hand.phase === "over";
        expect(new Set(allCards(game)).size).toBe(DECK_SIZE);
        expect(allCards(game)).toHaveLength(DECK_SIZE);
        expect(game.players.reduce((n, player) => n + player.hand.length, 0)).toBe(
          game.hand.phase === "discard" || melded ? 21 : 20
        );
        expect(game.turnsHistory.length).toBeLessThan(3000);
      }
      expect(game.scores[matchWinner(game)]).toBeGreaterThanOrEqual(100);
      expect(() => play(game)).toThrow();

      const rebuilt = rebuildGame(JSON.parse(JSON.stringify(game)));
      expect(rebuilt.hand).toEqual(game.hand);
      expect(rebuilt.results).toEqual(game.results);
      expect(rebuilt.scores).toEqual(game.scores);
    }
  });
});
