/**
 * Three-way merge of a proposed write into the authority's current state
 * (docs/P2P_DESIGN.md, "Game state").
 *
 * `base` is the replica the writer last saw, `current` the authority's state,
 * `proposed` the writer's new state. Only what the writer changed relative to
 * `base` is applied, so concurrent writes (lobby joins, chat, reactions)
 * all survive, while two different moves for the same turn
 * cannot both win.
 *
 * Pure: inputs are not modified, the result shares no object with them.
 */
import { cloneDeep, isEqual } from "lodash";
import { isGameOver } from "~/lib/actions";
import IGameState, { IGameStatus, IMessage, IPlayer, ITurn } from "~/lib/state";
import { GameDocument, materialize, toDocument, tryMaterialize } from "./document";
import { RejectionReason } from "./types";

export type MergeResult = { ok: true; game: GameDocument; changed: boolean } | { ok: false; reason: RejectionReason };

type Input = GameDocument | Partial<IGameState>;

function isPrefix(prefix: ITurn[], turns: ITurn[]): boolean {
  return prefix.length <= turns.length && isEqual(prefix, turns.slice(0, prefix.length));
}

function mergeTurns(base: ITurn[], current: ITurn[], proposed: ITurn[]): ITurn[] | null {
  if (isEqual(proposed, base)) {
    return current;
  }
  if (isEqual(current, base)) {
    // Moves on top of the state the writer saw. Anything else rewrites history (there is no
    // taking back a move in a game with hidden cards): refused.
    return isPrefix(base, proposed) ? proposed : null;
  }
  if (isEqual(current, proposed)) {
    // The same move was already applied.
    return current;
  }
  if (isPrefix(base, proposed) && isPrefix(proposed, current)) {
    // The same moves were already applied, maybe followed by more (e.g. a bot
    // turn proposed twice, or re-proposed after a split brain).
    return current;
  }
  if (isPrefix(base, current) && isPrefix(current, proposed)) {
    // The writer already had the turns applied since its base (e.g. its own
    // pending move) and adds more on top of them.
    return proposed;
  }
  return null;
}

function mergePlayers(
  base: GameDocument,
  current: GameDocument,
  proposed: GameDocument
): { players: IPlayer[] } | { reason: "game-full" | "game-started" } {
  const players = cloneDeep(current.players);
  const baseById = new Map(base.players.map((player) => [player.id, player]));
  const joiners: IPlayer[] = [];

  proposed.players.forEach((proposedPlayer) => {
    const player = players.find((p) => p.id === proposedPlayer.id);
    if (!player) {
      if (!joiners.some((p) => p.id === proposedPlayer.id)) {
        joiners.push(cloneDeep(proposedPlayer));
      }
      return;
    }

    // Seat type is fixed once play starts.
    const basePlayer = baseById.get(proposedPlayer.id);
    const keys = new Set([...Object.keys(basePlayer || {}), ...Object.keys(proposedPlayer)]);
    keys.delete("id");
    if (current.status !== IGameStatus.LOBBY) keys.delete("bot");
    keys.forEach((key) => {
      const value = proposedPlayer[key];
      if (basePlayer && isEqual(value, basePlayer[key])) {
        return;
      }
      if (value === undefined) {
        delete player[key];
      } else {
        player[key] = cloneDeep(value);
      }
    });
  });

  if (joiners.length) {
    if (current.status !== IGameStatus.LOBBY) {
      return { reason: "game-started" };
    }
    if (players.length + joiners.length > current.options.playersCount) {
      return { reason: "game-full" };
    }
  }

  // Join order deals the hands: current order first, newcomers in arrival order.
  return { players: [...players, ...joiners] };
}

function messageKey(message: IMessage): string {
  return message.id ? `id:${message.id}` : `json:${JSON.stringify(message)}`;
}

function mergeMessages(current: IMessage[], proposed: IMessage[]): IMessage[] {
  const known = new Set(current.map(messageKey));
  const added = proposed.filter((message) => {
    const key = messageKey(message);
    if (known.has(key)) {
      return false;
    }
    known.add(key);
    return true;
  });

  return cloneDeep([...current, ...added]);
}

/**
 * Merge `proposed` (written on top of `base`) into `current`:
 *
 * - turnsHistory: unchanged from base -> keep current; current still equal to
 *   base -> take proposed when it adds moves; both changed -> no-op when
 *   current already starts with proposed (the same move twice, e.g. a bot turn
 *   or both players dealing the next hand), take proposed when it extends
 *   current which extends base, else rejected ("turn-conflict": the turn
 *   already moved on). The result must replay legally.
 * - players: union by id, current order then joiners in arrival order; field
 *   changes applied where proposed differs from base. Joins after the lobby
 *   ("game-started") or beyond playersCount ("game-full") are rejected.
 * - messages: union by id, current order first.
 * - lobby options: proposed where it differs from base, else current.
 * - nextGameId: the first one set stays, so two players asking for a rematch
 *   at once end up in the same game.
 * - status and endedAt: derived here from the accepted change.
 *
 * `changed` tells whether the result differs from `current`.
 */
export function mergeGame(
  baseInput: Input,
  currentInput: Input,
  proposedInput: Input,
  { now = Date.now }: { now?: () => number } = {}
): MergeResult {
  const base = toDocument(baseInput);
  const current = toDocument(currentInput);
  const proposed = toDocument(proposedInput);

  if (proposed.id !== current.id || base.id !== current.id) {
    return { ok: false, reason: "wrong-game" };
  }

  const turnsHistory = mergeTurns(base.turnsHistory, current.turnsHistory, proposed.turnsHistory);
  if (!turnsHistory) {
    return { ok: false, reason: "turn-conflict" };
  }
  const turnsChanged = !isEqual(turnsHistory, current.turnsHistory);

  const players = mergePlayers(base, current, proposed);
  if ("reason" in players) {
    return { ok: false, reason: players.reason };
  }

  const merged: GameDocument = {
    ...cloneDeep(current),
    players: players.players,
    turnsHistory: cloneDeep(turnsHistory),
    messages: mergeMessages(current.messages, proposed.messages),
  };

  if (current.status === IGameStatus.LOBBY && !isEqual(proposed.options, base.options)) {
    merged.options = cloneDeep(proposed.options);
  }
  if (!current.nextGameId && proposed.nextGameId) {
    merged.nextGameId = proposed.nextGameId;
  }

  if (
    current.status === IGameStatus.LOBBY &&
    base.status === IGameStatus.LOBBY &&
    proposed.status === IGameStatus.ONGOING
  ) {
    merged.status = IGameStatus.ONGOING;
    if (proposed.startedAt != null) merged.startedAt = proposed.startedAt;
  }
  if (turnsChanged) {
    // Not tryMaterialize: the status still is the one before the move.
    let over: boolean;
    try {
      over = isGameOver(materialize(merged));
    } catch {
      return { ok: false, reason: "invalid" };
    }
    if (over) {
      merged.status = IGameStatus.OVER;
      merged.endedAt = now();
    }
    if (!tryMaterialize(merged)) return { ok: false, reason: "invalid" };
  }
  return { ok: true, game: merged, changed: !isEqual(merged, current) };
}
