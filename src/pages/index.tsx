import Link from "next/link";
import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSession } from "~/hooks/session";
import { logFailedPromise } from "~/lib/errors";
// Types only: the sync engine is loaded once the page is up (see Home).
import type { RecentGame } from "~/lib/network";
import { gameUrl, newGameUrl } from "~/lib/routes";
import { GameMode, IGameStatus } from "~/lib/state";

const MAX_RECENT_GAMES = 5;

interface StoredGame {
  updatedAt: number;
  game: { id: string; status: IGameStatus; players: { id: string; name: string }[] };
}

/** The games `playerId` has a seat in: unfinished ones first, then the most recently played. */
export function pickRecentGames(replicas: StoredGame[], playerId: string | null): RecentGame[] {
  const rank = (game: RecentGame) => (game.status === IGameStatus.OVER ? 1 : 0);

  return replicas
    .filter(({ game }) => playerId && game.players.some((player) => player.id === playerId))
    .map(({ game, updatedAt }) => ({
      id: game.id,
      status: game.status,
      playersNames: game.players.filter((player) => player.id !== playerId).map((player) => player.name),
      updatedAt,
    }))
    .sort((a, b) => rank(a) - rank(b) || b.updatedAt - a.updatedAt)
    .slice(0, MAX_RECENT_GAMES);
}

export default function Home() {
  const { t } = useTranslation();
  const { playerId } = useSession();
  const [recentGames, setRecentGames] = useState<RecentGame[]>([]);

  // Pre-rendered without localStorage: list the games once mounted, and again when the tab comes back.
  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      import("~/lib/network")
        .then(({ getNetworkNode }) => {
          if (!cancelled) setRecentGames(pickRecentGames(getNetworkNode()?.store.list() ?? [], playerId));
        })
        .catch(logFailedPromise);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") refresh();
    };

    refresh();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [playerId]);

  return (
    <main className="page">
      <div className="page-column justify-center">
        <h1 className="display f1 tc">{t("ginrummy")}</h1>
        <p className="lavender tc mt3 mb4">{t("tagline")}</p>

        <nav className="flex flex-column stack">
          <Link className="btn btn-primary" href={newGameUrl(GameMode.NETWORK)} id="play-friend">
            {t("home.friend")}
          </Link>
          <Link className="btn" href={newGameUrl(GameMode.SOLO)} id="play-solo">
            {t("home.solo")}
          </Link>
          <Link className="btn" href={newGameUrl(GameMode.PASS_AND_PLAY)} id="play-shared">
            {t("home.passAndPlay")}
          </Link>
          <Link className="btn btn-quiet" href="/join-game/" id="join">
            {t("home.join")}
          </Link>
        </nav>

        {recentGames.length > 0 && (
          <section className="mt4">
            <h2 className="f5 fw6 mb2">{t("home.recent")}</h2>
            {recentGames.map((game) => (
              <Link
                key={game.id}
                className="flex justify-between pv2 bb b--yellow-light no-underline"
                href={gameUrl(game.id)}
                style={{ color: "inherit" }}
              >
                <span className="truncate mr3">{game.playersNames.join(", ") || game.id}</span>
                <span className="lavender nowrap">{t(`home.${game.status}`)}</span>
              </Link>
            ))}
          </section>
        )}

        <p className="tc mt4">
          <Link className="link" href="/rules/">
            {t("home.rules")}
          </Link>
        </p>
      </div>
    </main>
  );
}
