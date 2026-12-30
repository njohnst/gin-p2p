import { useRouter } from "next/router";
import React, { useEffect } from "react";
import GameIndex from "~/components/GameIndex";
import LoadingScreen from "~/components/loadingScreen";
import { useKeepAwake, useLeaveWarning } from "~/hooks/keepAwake";
import { useNearbyLinks } from "~/hooks/networkMode";
import { logFailedPromise } from "~/lib/errors";
import { queryParam } from "~/lib/routes";

/**
 * The game page: /play/?gameId=<gameId> (see ~/lib/routes).
 * Rendered on the client only: the query is empty until the router is ready.
 */
export default function Play() {
  const router = useRouter();
  const gameId = router.isReady ? queryParam(router.query.gameId) : null;

  useEffect(() => {
    if (router.isReady && !gameId) {
      router.replace("/").catch(logFailedPromise);
    }
  }, [router, gameId]);

  if (!gameId) {
    return <LoadingScreen />;
  }

  // Remount everything when moving to another game (e.g. "New game" at the end of one)
  return <GamePage key={gameId} gameId={gameId} />;
}

function GamePage(props: { gameId: string }) {
  const { gameId } = props;
  return (
    <>
      <GameIndex gameId={gameId} />
      <NearbyPlay />
    </>
  );
}

/**
 * While QR-created links to other devices are open, keep the screen awake and ask before leaving
 * the page: a reload or a phone locking itself loses them.
 */
function NearbyPlay() {
  const links = useNearbyLinks();
  const linked = !!links?.some((link) => link.state === "open");
  useKeepAwake(linked);
  useLeaveWarning(linked);
  return null;
}
