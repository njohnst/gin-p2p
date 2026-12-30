import React, { FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import HomeButton from "~/components/homeButton";
import ConnectionIndicator from "~/components/connectionIndicator";
import ShareGame from "~/components/shareGame";
import { useGame, useSeat } from "~/hooks/game";
import { useSession } from "~/hooks/session";
import { logFailedPromise } from "~/lib/errors";
import { joinMatch, loadName, MAX_NAME_LENGTH, saveName } from "~/lib/matches";
import { updateGame } from "~/lib/network";

/** Before the match: the host shares the game, the guest takes the free seat (which starts it). */
export default function Lobby() {
  const { t } = useTranslation();
  const game = useGame();
  const seat = useSeat(game);
  const { playerId } = useSession();
  const [name, setName] = useState(loadName);
  const { variant, target } = game.options;

  function onJoin(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    saveName(name);
    updateGame(joinMatch(game, playerId, name)).catch(logFailedPromise);
  }

  const settings = <p className="lavender">{t("lobby.settings", { variant: t(`variant.${variant}`), target })}</p>;

  return (
    <main className="page">
      <div className="absolute top-1 right-1 flex items-center">
        <ConnectionIndicator />
        <HomeButton />
      </div>
      <div className="page-column justify-center">
        {seat >= 0 ? (
          <div className="tc">
            <h1 className="display f2">{t("lobby.waiting")}</h1>
            <p>{t("lobby.waitingHint")}</p>
            {settings}
            <ShareGame className="mt4" gameId={game.id} />
          </div>
        ) : (
          <form className="stack" onSubmit={onJoin}>
            <h1 className="display f2">{t("lobby.invited", { name: game.players[0]?.name })}</h1>
            {settings}
            <div>
              <label className="field-label" htmlFor="player-name">
                {t("setup.yourName")}
              </label>
              <input
                autoFocus
                autoComplete="nickname"
                className="text-field"
                id="player-name"
                maxLength={MAX_NAME_LENGTH}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <button className="btn btn-primary w-100" disabled={!name.trim()} id="join-game" type="submit">
              {t("lobby.join")}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
