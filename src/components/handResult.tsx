import classnames from "classnames";
import Router from "next/router";
import React from "react";
import { useTranslation } from "react-i18next";
import { PlayingCard } from "~/components/playingCard";
import { useGame, useSeat } from "~/hooks/game";
import { BIG_GIN_BONUS, GIN_BONUS, matchWinner, UNDERCUT_BONUS } from "~/lib/actions";
import { Card, sortBySuit } from "~/lib/cards";
import { logFailedPromise } from "~/lib/errors";
import { GameMode, IHandResult } from "~/lib/state";

interface Props {
  onNext: () => void;
  onRematch: () => void;
}

/** The end of a hand: who won what and why, both hands laid out, and the way on. */
export default function HandResult({ onNext, onRematch }: Props) {
  const { t } = useTranslation();
  const game = useGame();
  // On a shared device both players are looking: nobody is "you".
  const seat = useSeat(game);
  const you = game.options.gameMode === GameMode.PASS_AND_PLAY ? -1 : seat;
  const result = game.results[game.results.length - 1];
  const winner = matchWinner(game);
  const nameOf = (player: number) => game.players[player].name;

  return (
    <main className="page">
      <div className="result">
        <Headline nameOf={nameOf} result={result} you={you} />

        {result.type !== "void" && (
          <>
            <Cards
              deadwood={result.knockerCards.deadwood}
              melds={result.knockerCards.melds}
              name={nameOf(result.knocker)}
              value={result.knockerCards.value}
            />
            <Cards
              deadwood={result.defenderCards.deadwood}
              laidOff={result.defenderCards.layOffs.map(({ card }) => card)}
              melds={result.defenderCards.melds}
              name={nameOf(1 - result.knocker)}
              value={result.defenderCards.value}
            />
          </>
        )}

        <Scores nameOf={nameOf} />

        {winner !== null && (
          <h2 className="display f3 mt4 tc txt-yellow">
            {winner === you ? t("result.matchYou") : t("result.matchPlayer", { name: nameOf(winner) })}
          </h2>
        )}

        <div className="flex justify-center mt4">
          {winner === null ? (
            <button className="btn btn-primary" id="next-hand" type="button" onClick={onNext}>
              {t("result.next")}
            </button>
          ) : (
            <>
              <button
                className="btn btn-quiet mr2"
                type="button"
                onClick={() => Router.push("/").catch(logFailedPromise)}
              >
                {t("backMenu")}
              </button>
              {(seat >= 0 || game.nextGameId) && (
                <button className="btn btn-primary" id="rematch" type="button" onClick={onRematch}>
                  {game.nextGameId && seat >= 0 && you >= 0
                    ? t("result.joinRematch", { name: nameOf(1 - seat) })
                    : t("result.rematch")}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}

function Headline(props: { result: IHandResult; you: number; nameOf: (player: number) => string }) {
  const { result, you, nameOf } = props;
  const { t } = useTranslation();

  if (result.type === "void") {
    return (
      <div className="tc">
        <h1 className="display f2">{t("result.void")}</h1>
        <p className="lavender">{t("result.voidHint")}</p>
      </div>
    );
  }

  const { knocker, winner, points, knockerCards, defenderCards } = result;
  const bonus = { gin: GIN_BONUS, bigGin: BIG_GIN_BONUS, undercut: UNDERCUT_BONUS, knock: 0 }[result.type];

  return (
    <div className="tc">
      <h1 className="display f2" id="hand-result">
        {winner === you ? t("result.youWin", { points }) : t("result.playerWins", { name: nameOf(winner), points })}
      </h1>
      <p className="mb1">
        {result.type === "undercut"
          ? t("result.undercut", { name: nameOf(knocker), knock: knockerCards.value, count: defenderCards.value })
          : t(`result.${result.type}`, { name: nameOf(knocker), count: knockerCards.value })}
      </p>
      <p className="lavender mt0">
        {result.type === "knock"
          ? t("result.sumKnock", { defender: defenderCards.value, knocker: knockerCards.value })
          : t("result.sumBonus", { difference: points - bonus, bonus })}
      </p>
    </div>
  );
}

interface CardsProps {
  name: string;
  melds: Card[][];
  deadwood: Card[];
  value: number;
  laidOff?: Card[];
}

function Cards({ name, melds, deadwood, value, laidOff = [] }: CardsProps) {
  const { t } = useTranslation();
  const group = (cards: Card[], className?: string, cardClass?: string) => (
    <div key={cards.join()} className={classnames("meld-group", className)}>
      {cards.map((card) => (
        <PlayingCard key={card} card={card} className={cardClass} />
      ))}
    </div>
  );

  return (
    <section className="result-player">
      <div className="result-row">
        <span className="fw6">{name}</span>
        <span className="lavender f6">
          {deadwood.length ? t("result.deadwood", { count: value }) : t("result.noDeadwood")}
        </span>
      </div>
      <div className="meld-row">
        {melds.map((meld) => group(sortBySuit(meld)))}
        {deadwood.length > 0 && group(deadwood, "loose")}
      </div>
      {laidOff.length > 0 && (
        <>
          <p className="txt-yellow f6 mt1 mb2">{t("result.laidOff")}</p>
          <div className="meld-row">{group(laidOff, undefined, "laid-off")}</div>
        </>
      )}
    </section>
  );
}

function Scores({ nameOf }: { nameOf: (player: number) => string }) {
  const { t } = useTranslation();
  const game = useGame();
  return (
    <table aria-label={t("result.history")} className="score-table mt4">
      <thead>
        <tr>
          <th scope="col">{t("result.handNumber")}</th>
          <th scope="col">{nameOf(0)}</th>
          <th scope="col">{nameOf(1)}</th>
        </tr>
      </thead>
      <tbody>
        {game.results.map(({ number, winner, points }) => (
          <tr key={number}>
            <td>{number + 1}</td>
            <td>{winner === 0 ? points : "–"}</td>
            <td>{winner === 1 ? points : "–"}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="fw6">
          <td>{t("table.target", { target: game.options.target })}</td>
          <td>{game.scores[0]}</td>
          <td>{game.scores[1]}</td>
        </tr>
      </tfoot>
    </table>
  );
}
