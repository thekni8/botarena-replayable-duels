# BotArena — Replayable Duels

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/thekni8/botarena-replayable-duels/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/thekni8/botarena-replayable-duels/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

A complete, playable browser app where two bot strategies bid on delivery
orders, with deterministic replays, a leaderboard and a version comparison.
Same seed + same bots = byte-identical duel log and log hash, every time.

## How to open

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no
dependencies, no network calls from the page. Screens: **1 Arena** (live
duel), **2 Replay** (step all 60 orders with plain-words reasons),
**3 Leaderboard** (round-robin league), **4 Compare versions** (X vs Y on
the same opponents/seeds, with changed orders), **5 Developer** (bot
interface + JSON export/import). Keyboard: space play/pause, arrows step,
1–5 switch screens.

## Duel rules

- Exactly 30 delivery orders per sequence: size 1–5 capacity units,
  price ceiling 8–28 points.
- Each bot starts each playing with 24 capacity units.
- Per order both bots submit one hidden integer bid, or pass.
- A bid is valid only if it is an integer, **> cost** (3 points/unit, so
  `> 3*size`), **<= ceiling**, and the bot has at least `size` capacity
  left. Invalid bids are treated as a pass, with the reason in the log.
- **Lowest valid bid wins. Tie → Seat 1** (fixed seat priority, shown on
  screen). The winner spends `size` capacity and earns `bid - 3*size`.
- No valid bid: the order goes to nobody; nobody spends or earns.
- The same 30-order sequence is played **twice**, seats swapped, capacity
  reset to 24. Duel score is the sum over both playings; higher total
  wins, equal totals draw.

Built-in bots: Sprint, Marge, Taktik, Zufall-fix, Sparer, Spiegel, plus
Taktik v1 (fixed margin) vs Taktik v2 (adaptive) for version comparison.

## Bot interface

A bot is a plain object with a `bid(visibleState)` function:

```js
const myBot = {
  id: 'my-bot',              // unique, stable (seeds its rng stream)
  name: 'My Bot',
  blurb: 'One line about the strategy.',
  bid(visibleState) {
    // visibleState: { orderIndex, ordersLeft, playingNumber,
    //   size, ceiling, cost, capacityLeft, opponentCapacityLeft,
    //   myScore, opponentScore, seat, tiePrioritySeat,
    //   history,   // revealed past orders of this playing
    //   rng }      // seeded () -> [0,1); the only randomness allowed
    // Return an integer bid, or null to pass.
    if (visibleState.capacityLeft < visibleState.size) return null;
    return visibleState.cost + 2;
  },
};
```

## How to add a bot

1. Write the bot object above (see `game/src/bots.js` for six examples and
   `game/src/bot-interface.js` for the full contract).
2. Add it to the registry in `game/src/bots.js` (`LEAGUE_BOTS` for the
   league table, `ALL_BOTS` to make it selectable everywhere).
3. It immediately appears in Arena, Replay, Leaderboard and Compare.
   Use only `visibleState.rng` for randomness so replays stay identical.

## Replay proof & duel logs

Every duel shows its **seed + log hash** (hash of the canonical duel log).
The Replay screen re-runs the duel from seed+bots and checks the hash
matches. The Developer screen exports the full duel log as JSON
(download/copy) and imports a log back into Replay, validating its shape
and hash and rejecting malformed files with a clear error.

## Checks

```sh
node engine-tests.mjs        # engine rules, determinism, league, compare, export/import
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build dossier output
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
