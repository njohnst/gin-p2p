import classnames from "classnames";
import Router from "next/router";
import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import Chat from "~/components/chat";
import ConnectionIndicator from "~/components/connectionIndicator";
import Hand, { HandSort } from "~/components/hand";
import HandResult from "~/components/handResult";
import Lobby from "~/components/lobby";
import { CardBack, CardButton, PlayingCard } from "~/components/playingCard";
import { useConnection } from "~/hooks/connection";
import { useGame, useSeat } from "~/hooks/game";
import useLocalStorage from "~/hooks/localStorage";
import { canBigGin, canDiscard, canDrawDiscard, canKnock, commitAction, nextDealer } from "~/lib/actions";
import { play } from "~/lib/ai";
import { Card, cardLabel, cardName } from "~/lib/cards";
import { logFailedPromise } from "~/lib/errors";
import { rematch } from "~/lib/matches";
import { deadwoodOf } from "~/lib/melds";
import { updateGame } from "~/lib/network";
import { gameUrl } from "~/lib/routes";
import IGameState, { GameMode, IAction, IGameStatus } from "~/lib/state";

/** How long the computer seems to think. */
const BOT_DELAY_MS = 900;

interface Props {
  /** Show a state at once, before the peer ordering the moves has confirmed it. */
  onGameChange: (game: IGameState) => void;
}

export default function GameTable({ onGameChange }: Props) {
  const game = useGame();
  const connection = useConnection();
  const [wantsRematch, setWantsRematch] = useState(false);

  /**
   * How many finished hands this player has looked at. The result of a hand stays up until they
   * move on, even if the opponent has already dealt the next one.
   */
  const [seenResults, setSeenResults] = useState(() =>
    game.hand?.phase === "over" ? game.results.length - 1 : game.results.length
  );

  function commit(action: IAction) {
    let next: IGameState;
    try {
      next = commitAction(game, action);
    } catch (e) {
      // The screen was about to change (e.g. a double tap).
      console.warn("[game] move ignored", e);
      return;
    }
    onGameChange({ ...next, synced: false });
    updateGame(next).catch(logFailedPromise);
  }

  /** The computer plays in the one tab that orders the moves. */
  const runsBots = !!connection?.isAuthority;
  useEffect(() => {
    if (!runsBots || !game.synced || game.status !== IGameStatus.ONGOING) return;
    if (game.hand.phase === "over" || !game.players[game.currentPlayer].bot) return;

    const timeout = setTimeout(() => updateGame(play(game)).catch(logFailedPromise), BOT_DELAY_MS);
    return () => clearTimeout(timeout);
  }, [game, runsBots]);

  /** Whoever asked first made the next game: go there once the peers agree on which one it is. */
  const { nextGameId } = game;
  useEffect(() => {
    if (wantsRematch && nextGameId) {
      Router.push(gameUrl(nextGameId)).catch(logFailedPromise);
    }
  }, [wantsRematch, nextGameId]);

  function onRematch() {
    setWantsRematch(true);
    if (nextGameId) return;
    const next = rematch(game);
    updateGame(next)
      .then(() => updateGame({ ...game, nextGameId: next.id }))
      .catch(logFailedPromise);
  }

  if (game.status === IGameStatus.LOBBY) {
    return <Lobby />;
  }

  if (game.results.length > seenResults) {
    return (
      <HandResult
        onNext={() => {
          setSeenResults(game.results.length);
          if (game.hand.phase === "over") commit({ action: "deal", from: nextDealer(game) });
        }}
        onRematch={onRematch}
      />
    );
  }

  return <Table onAction={commit} />;
}

function Table({ onAction }: { onAction: (action: IAction) => void }) {
  const { t } = useTranslation();
  const game = useGame();
  const seat = useSeat(game);
  const { hand, options, currentPlayer } = game;
  const shared = options.gameMode === GameMode.PASS_AND_PLAY;

  const [selected, setSelected] = useState<Card | null>(null);
  const [sort, setSort] = useLocalStorage<HandSort>("ginrummy.sort", "melds");
  /** Shared device: who said they are holding it. */
  const [holder, setHolder] = useState<number | null>(null);

  const watching = seat < 0;
  const me = watching ? 0 : seat;
  const opponent = 1 - me;
  const cards = game.players[me].hand;
  const myTurn = seat === currentPlayer && hand.phase !== "over";

  // A card is only selected for the turn it was tapped in.
  useEffect(() => setSelected(null), [game.turnsHistory.length]);

  useEffect(() => {
    if (options.gameMode !== GameMode.NETWORK) return;
    const title = document.title;
    if (myTurn) document.title = `● ${title}`;
    return () => {
      document.title = title;
    };
  }, [myTurn, options.gameMode]);

  if (shared && holder !== currentPlayer) {
    const { name } = game.players[currentPlayer];
    return (
      <div className="page">
        <div className="page-column items-center justify-center tc">
          <h1 className="display f2">{t("pass.title", { name })}</h1>
          <p className="lavender mv4">{t("pass.hint")}</p>
          <LastMoves viewer={currentPlayer} />
          <button
            className="btn btn-primary mt4"
            id="show-cards"
            type="button"
            onClick={() => setHolder(currentPlayer)}
          >
            {t("pass.ready", { name })}
          </button>
        </div>
      </div>
    );
  }

  return (
    <main className="table">
      <TopBar />

      <section aria-label={game.players[opponent].name}>
        <SeatLine player={opponent} />
        <div
          aria-label={t("table.opponentCards", {
            name: game.players[opponent].name,
            count: game.players[opponent].hand.length,
          })}
          className="fan fan-opponent"
          role="img"
        >
          {game.players[opponent].hand.map((_, i) => (
            <div key={i} className="fan-slot">
              <CardBack />
            </div>
          ))}
        </div>
      </section>

      <section className="felt">
        <Piles myTurn={myTurn} onAction={onAction} />
        <p aria-live="polite" className="status" role="status">
          <LastMoves viewer={me} />
          <Prompt cards={cards} myTurn={myTurn} selected={selected} watching={watching} />
        </p>
      </section>

      <section aria-label={game.players[me].name}>
        <div className="hand-tools">
          <SeatLine player={me} />
          {!watching && (
            <div aria-label={t("table.sort")} className="sorts" role="group">
              {(["melds", "suit", "rank"] as HandSort[]).map((value) => (
                <button key={value} aria-pressed={sort === value} type="button" onClick={() => setSort(value)}>
                  {t({ melds: "table.sortMelds", suit: "table.sortSuit", rank: "table.sortRank" }[value])}
                </button>
              ))}
            </div>
          )}
        </div>
        {watching ? (
          <div className="fan hand">
            {cards.map((_, i) => (
              <div key={i} className="fan-slot">
                <CardBack />
              </div>
            ))}
          </div>
        ) : (
          <Hand
            active={myTurn && hand.phase === "discard"}
            cards={cards}
            drawn={myTurn && hand.drawn ? hand.drawn.card : null}
            selected={selected}
            sort={sort}
            onSelect={(card) => setSelected(card === selected ? null : card)}
          />
        )}
        {!watching && <Deadwood cards={cards} selected={selected} />}
        {!watching && <Actions cards={cards} myTurn={myTurn} selected={selected} onAction={onAction} />}
      </section>
    </main>
  );
}

function TopBar() {
  const { t } = useTranslation();
  const game = useGame();
  const { hand, options } = game;
  return (
    <header className="table-bar">
      <button
        aria-label={t("backMenu")}
        className="btn btn-quiet btn-small"
        type="button"
        onClick={() => Router.push("/").catch(logFailedPromise)}
      >
        ☰
      </button>
      <span className="f6 lavender">
        {t("table.hand", { number: hand.number + 1 })} · {t("table.target", { target: options.target })}
      </span>
      <span className="flex items-center">
        <ConnectionIndicator />
        {options.gameMode === GameMode.NETWORK && <Chat />}
      </span>
    </header>
  );
}

function SeatLine({ player }: { player: number }) {
  const { t } = useTranslation();
  const game = useGame();
  const { name, reaction } = game.players[player];
  return (
    <div className="seat">
      <span className="seat-name">{name}</span>
      {reaction && <span className="ml2">{reaction}</span>}
      <span className="seat-score">{game.scores[player]}</span>
      {game.hand.dealer === player && <span className="seat-tag">{t("table.dealer")}</span>}
    </div>
  );
}

function Piles({ myTurn, onAction }: { myTurn: boolean; onAction: (action: IAction) => void }) {
  const { t } = useTranslation();
  const { hand, currentPlayer: from } = useGame();
  const top = hand.discardPile[hand.discardPile.length - 1];
  const canTake = myTurn && canDrawDiscard(hand);

  return (
    <div className="piles">
      <div className="pile">
        <button
          aria-label={t("table.stockLabel", { count: hand.stock.length })}
          className="card card-back"
          disabled={!myTurn || hand.phase !== "draw"}
          id="stock"
          type="button"
          onClick={() => onAction({ action: "draw", from, source: "stock" })}
        />
        <span className="pile-caption">
          {t("table.stock")} · {hand.stock.length}
        </span>
      </div>
      <div className="pile">
        {top === undefined ? (
          <span aria-label={t("table.emptyPile")} className="card pile-empty" role="img" />
        ) : canTake ? (
          <CardButton
            aria-label={t("table.takeLabel", { card: cardName(top) })}
            card={top}
            id="discard-pile"
            onClick={() => onAction({ action: "draw", from, source: "discard" })}
          />
        ) : (
          <PlayingCard card={top} />
        )}
        <span className="pile-caption">
          {hand.knockLimit === 0 ? t("table.ginOnly") : t("table.knockLimit", { count: hand.knockLimit })}
        </span>
      </div>
    </div>
  );
}

/** What the opponent did since this player's last move, e.g. "Ann took the 7♥. Ann discarded the K♣." */
function LastMoves({ viewer }: { viewer: number }) {
  const { t } = useTranslation();
  const game = useGame();

  const moves: IAction[] = [];
  for (let i = game.turnsHistory.length - 1; i >= 0 && moves.length < 2; i--) {
    const { action } = game.turnsHistory[i];
    if (action.from === viewer || action.action === "deal") break;
    moves.unshift(action);
  }

  // The upcard or discard taken isn't part of the action: it is what they are known to hold.
  const taken = game.hand.known[1 - viewer];
  const text = moves
    .map((action) => {
      const { name } = game.players[action.from];
      switch (action.action) {
        case "pass":
          return t("log.pass", { name });
        case "draw":
          return action.source === "stock" || !taken.length
            ? t("log.drawStock", { name })
            : t("log.drawDiscard", { name, card: cardLabel(taken[taken.length - 1]) });
        case "discard":
          return t("log.discard", { name, card: cardLabel(action.card) });
        default:
          return null;
      }
    })
    .filter(Boolean)
    .join(". ");

  return text ? <span className="status-log">{text}.</span> : null;
}

interface TurnProps {
  cards: Card[];
  myTurn: boolean;
  selected: Card | null;
}

function Prompt({ cards, myTurn, selected, watching }: TurnProps & { watching: boolean }) {
  const { t } = useTranslation();
  const game = useGame();
  const { hand } = game;

  if (watching) return <>{t("table.watching")}</>;
  if (!myTurn) {
    const { name, bot } = game.players[game.currentPlayer];
    return <>{t(bot ? "prompt.thinking" : "prompt.waiting", { name })}</>;
  }

  if (hand.phase === "discard") {
    if (selected !== null && !canDiscard(hand, selected)) return <>{t("prompt.justTaken")}</>;
    if (canBigGin(hand, cards)) return <>{t("prompt.canBigGin")}</>;
    const knocks = cards.filter((card) => canKnock(hand, cards, card));
    if (knocks.some((card) => deadwoodOf(cards.filter((c) => c !== card)) === 0)) return <>{t("prompt.canGin")}</>;
    return <>{t(knocks.length ? "prompt.canKnock" : "prompt.discard")}</>;
  }

  if (hand.stockOnly) return <>{t("prompt.stockOnly")}</>;
  const card = cardLabel(hand.discardPile[hand.discardPile.length - 1]);
  return <>{t(hand.phase === "upcard" ? "prompt.upcard" : "prompt.draw", { card })}</>;
}

/** What the hand would count without the card about to be put down. */
function useDeadwood(cards: Card[], selected: Card | null): number {
  return useMemo(() => deadwoodOf(cards.filter((card) => card !== selected)), [cards, selected]);
}

function Deadwood({ cards, selected }: { cards: Card[]; selected: Card | null }) {
  const { t } = useTranslation();
  return (
    <p className="deadwood" id="deadwood">
      {t("table.deadwood", { count: useDeadwood(cards, selected) })}
    </p>
  );
}

function Actions({ cards, myTurn, selected, onAction }: TurnProps & { onAction: (action: IAction) => void }) {
  const { t } = useTranslation();
  const { hand, currentPlayer: from } = useGame();
  const deadwood = useDeadwood(cards, selected);

  // Keeps its height, so that the hand doesn't jump between turns.
  if (!myTurn) return <div className="actions" />;

  if (hand.phase !== "discard") {
    const top = hand.discardPile[hand.discardPile.length - 1];
    return (
      <div className="actions">
        {hand.phase === "upcard" ? (
          <button className="btn btn-quiet" id="pass" type="button" onClick={() => onAction({ action: "pass", from })}>
            {t("act.pass")}
          </button>
        ) : (
          <button
            className="btn"
            id="draw-stock"
            type="button"
            onClick={() => onAction({ action: "draw", from, source: "stock" })}
          >
            {t("act.drawStock")}
          </button>
        )}
        {canDrawDiscard(hand) && (
          <button
            className="btn"
            id="take"
            type="button"
            onClick={() => onAction({ action: "draw", from, source: "discard" })}
          >
            {t("act.take", { card: cardLabel(top) })}
          </button>
        )}
      </div>
    );
  }

  const ready = selected !== null && canDiscard(hand, selected);
  const knocks = ready && canKnock(hand, cards, selected);
  return (
    <div className="actions">
      {canBigGin(hand, cards) && (
        <button
          className="btn btn-primary"
          id="big-gin"
          type="button"
          onClick={() => onAction({ action: "bigGin", from })}
        >
          {t("act.bigGin")}
        </button>
      )}
      <button
        className={classnames("btn", { "btn-quiet": knocks })}
        disabled={!ready}
        id="discard"
        type="button"
        onClick={() => onAction({ action: "discard", from, card: selected })}
      >
        {selected === null ? t("act.discardNone") : t("act.discard", { card: cardLabel(selected) })}
      </button>
      {knocks && (
        <button
          className="btn btn-primary"
          id="knock"
          type="button"
          onClick={() => onAction({ action: "knock", from, card: selected })}
        >
          {deadwood === 0 ? t("act.gin") : t("act.knock", { count: deadwood })}
        </button>
      )}
    </div>
  );
}
