# Gin Rummy

Two-player gin rummy in the browser: no server, no account. Players' browsers talk directly over WebRTC.

- **Play a friend**: share a link or QR code. Without internet, two phones on the same Wi-Fi or hotspot
  connect by scanning each other's QR codes.
- **Play the computer**, which only uses what a player in its seat could know.
- **Two players on this device**: the cards stay hidden while you pass it over.

It opens offline after one visit.

## Rules

Ten cards each. The loser of a hand deals the next; the first player to 50, 100, 150 or 250 points wins.

| | |
|---|---|
| Knock | With 10 deadwood or less. Scores the difference in deadwood |
| Gin | Opponent's deadwood + 25 |
| Big gin (all 11 cards melded) | Opponent's deadwood + 31 |
| Undercut | The defender scores the difference + 25 |
| Two cards left in the stock | The hand is void and the same player deals again |

Variants: **classic**; **Oklahoma**, where the first upcard sets the knocking limit (an ace means 1, and
spades don't double); **straight gin**, with no knocking. There are no box or match bonuses. Melds and
lay-offs are worked out for you, always the best ones.

## Develop

Node 20 or later, and Yarn 1.

```sh
yarn install --ignore-engines
yarn dev            # http://localhost:3000
yarn test
yarn typecheck
yarn lint
yarn build          # static site in out/
yarn serve:static   # serve out/, also to other devices on the network
```

To play both seats in one browser, open two tabs with `?net=local&as=ann` and `?net=local&as=bob`.

## Deploy

`.github/workflows/deploy.yml` tests, builds and publishes to GitHub Pages on every push to `main`. In the
repository's settings, set Pages > Source to "GitHub Actions". Any other static host works: upload `out/`.
Optional build settings, such as a TURN relay for strict networks, are in `.env.sample`.

## Trust

Play with people you trust. Each browser holds the whole deck, so someone who opens the developer tools
can find their opponent's cards. See [docs/P2P_DESIGN.md](docs/P2P_DESIGN.md#trust-model).

## Credits

The network layer and project setup come from a serverless fork of
[bstnfrmry/hanabi](https://github.com/bstnfrmry/hanabi) by Bastien Formery. [MIT licence](licence).
