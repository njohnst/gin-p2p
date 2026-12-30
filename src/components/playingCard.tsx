import classnames from "classnames";
import React, { ButtonHTMLAttributes } from "react";
import { Card, cardName, isRed, rankOf, RANKS, suitOf, SUITS } from "~/lib/cards";

/** U+FE0E asks for the text glyph: some phones draw the suits as emoji otherwise. */
const glyph = (card: Card) => `${SUITS[suitOf(card)]}\uFE0E`;

function Face({ card }: { card: Card }) {
  return (
    <>
      <span aria-hidden className="card-index">
        {RANKS[rankOf(card)]}
        <span className="card-suit">{glyph(card)}</span>
      </span>
      <span aria-hidden className="card-suit card-pip">
        {glyph(card)}
      </span>
    </>
  );
}

export function PlayingCard({ card, className }: { card: Card; className?: string }) {
  return (
    <span aria-label={cardName(card)} className={classnames("card", { red: isRed(card) }, className)} role="img">
      <Face card={card} />
    </span>
  );
}

interface CardButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  card: Card;
}

export function CardButton({ card, className, ...attributes }: CardButtonProps) {
  return (
    <button
      aria-label={cardName(card)}
      className={classnames("card", { red: isRed(card) }, className)}
      type="button"
      {...attributes}
    >
      <Face card={card} />
    </button>
  );
}

export function CardBack({ className }: { className?: string }) {
  return <span aria-hidden className={classnames("card card-back", className)} />;
}
