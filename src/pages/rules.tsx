import React from "react";
import HomeButton from "~/components/homeButton";
import { BIG_GIN_BONUS, GIN_BONUS, UNDERCUT_BONUS } from "~/lib/actions";

/** Long prose: written here rather than in the locale file. */
export default function Rules() {
  return (
    <main className="page">
      <HomeButton className="absolute top-1 right-1" />
      <div className="page-column prose">
        <h1 className="display f2 pr4">How to play</h1>
        <p>
          Collect your ten cards into melds, and end the hand when the cards left over add up to little enough. First to
          the target score wins the match.
        </p>

        <h2>Melds and deadwood</h2>
        <ul>
          <li>A set is three or four cards of the same rank.</li>
          <li>
            A run is three or more cards in a row in one suit. The ace is low, so A-2-3 counts and Q-K-A does not.
          </li>
          <li>A card belongs to one meld at a time.</li>
          <li>Every other card is deadwood: aces count 1, jacks, queens and kings 10, and the rest their number.</li>
        </ul>

        <h2>Your turn</h2>
        <p>
          Draw the top card of the stock or of the discard pile, then discard one card. You can't discard the card you
          just took from the discard pile.
        </p>
        <p>
          The first turn is different. The player who didn't deal may take the face-up card or pass, then the dealer
          may. If both pass, the first player draws from the stock.
        </p>

        <h2>Ending the hand</h2>
        <ul>
          <li>
            <b>Knock</b> when your deadwood after discarding is 10 or less. Your opponent adds what they can to your
            melds, and you score the difference in deadwood.
          </li>
          <li>
            <b>Undercut:</b> if your opponent ends up with as little deadwood as you or less, they score the difference
            plus {UNDERCUT_BONUS}.
          </li>
          <li>
            <b>Gin</b> is no deadwood at all: your opponent's deadwood plus {GIN_BONUS}, and they can't add to your
            melds.
          </li>
          <li>
            <b>Big gin</b> is all eleven cards melded before discarding: the bonus is {BIG_GIN_BONUS}.
          </li>
          <li>If a turn ends with two cards left in the stock, nobody scores and the same player deals again.</li>
        </ul>
        <p>
          The game finds the best melds and adds cards to the knocker's melds for you. The loser of a hand deals the
          next.
        </p>

        <h2>Variants</h2>
        <ul>
          <li>
            <b>Oklahoma:</b> the first face-up card sets the most deadwood you can knock with. An ace means 1, a 6 means
            6, a face card 10.
          </li>
          <li>
            <b>Straight gin:</b> you can't knock. Play on until someone has gin.
          </li>
        </ul>
      </div>
    </main>
  );
}
