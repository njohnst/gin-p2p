import classnames from "classnames";
import React from "react";
import { useTranslation } from "react-i18next";
import { CardButton } from "~/components/playingCard";
import { Card, cardName, sortByRank, sortBySuit } from "~/lib/cards";
import { bestArrangement } from "~/lib/melds";

export type HandSort = "melds" | "suit" | "rank";

interface Slot {
  card: Card;
  melded: boolean;
  /** First card of a group: set apart from the previous one. */
  groupStart: boolean;
}

/** The cards in the order they are shown. Melds are marked whatever the order. */
export function arrangeHand(cards: Card[], sort: HandSort): Slot[] {
  const { melds, deadwood } = bestArrangement(cards);
  const melded = new Set(melds.flat());

  if (sort === "melds") {
    return [...melds.map(sortBySuit), deadwood].flatMap((group, i) =>
      group.map((card, j) => ({ card, melded: melded.has(card), groupStart: i > 0 && j === 0 }))
    );
  }
  return (sort === "suit" ? sortBySuit(cards) : sortByRank(cards)).map((card) => ({
    card,
    melded: melded.has(card),
    groupStart: false,
  }));
}

interface Props {
  cards: Card[];
  sort: HandSort;
  selected: Card | null;
  drawn: Card | null;
  /** Choosing a card to put down. */
  active: boolean;
  onSelect: (card: Card) => void;
}

export default function Hand(props: Props) {
  const { cards, sort, selected, drawn, active, onSelect } = props;
  const { t } = useTranslation();

  return (
    <div className="fan hand" id="hand">
      {arrangeHand(cards, sort).map(({ card, melded, groupStart }) => (
        <div key={card} className={classnames("fan-slot", { melded, "group-start": groupStart })}>
          <CardButton
            aria-label={[cardName(card), melded && t("table.melded"), card === drawn && t("table.justDrawn")]
              .filter(Boolean)
              .join(", ")}
            aria-pressed={card === selected}
            card={card}
            className={classnames({ selected: card === selected, drawn: card === drawn })}
            disabled={!active}
            onClick={() => onSelect(card)}
          />
          <div className="meld-mark" />
        </div>
      ))}
    </div>
  );
}
