import React, { useContext } from "react";
import { useSession } from "~/hooks/session";
import IGameState, { GameMode } from "~/lib/state";

export const GameContext = React.createContext<IGameState>(null);

export function useGame(): IGameState {
  return useContext(GameContext);
}

/**
 * The seat whose cards this screen shows: the player's own, the one to act on a shared device,
 * or -1 for someone watching.
 */
export function useSeat(game: IGameState): number {
  const { playerId } = useSession();
  if (game.options.gameMode === GameMode.PASS_AND_PLAY) return game.currentPlayer;
  return game.players.findIndex((player) => player.id === playerId);
}
