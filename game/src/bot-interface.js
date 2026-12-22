// The bot interface: what a bot sees, and what it must return.
// A bot is { id, name, blurb, bid(visibleState) -> integer bid | null }.
// Return null to pass. The engine validates every bid; an invalid bid is
// treated as a pass and the duel log records why.

export const BOT_INTERFACE_DOC = `// A BotArena bot is a plain object:
const myBot = {
  id: 'my-bot',            // unique, stable (seeds its rng stream)
  name: 'My Bot',
  blurb: 'One line about the strategy.',
  bid(visibleState) {
    // visibleState = {
    //   orderIndex, ordersLeft, playingNumber,
    //   size, ceiling, cost,              // cost = 3 * size
    //   capacityLeft, opponentCapacityLeft,
    //   myScore, opponentScore,
    //   seat, tiePrioritySeat,            // tiePrioritySeat is always 1
    //   history,  // revealed past orders of this playing
    //   rng,      // seeded fn () -> [0,1); the only randomness allowed
    // }
    // Return an integer bid, or null to pass.
    // Valid only if: cost < bid <= ceiling and capacityLeft >= size.
    if (visibleState.capacityLeft < visibleState.size) return null;
    return visibleState.cost + 2;
  },
};`;

export const EXAMPLE_BOT_SNIPPET = `// Example: bid cost+2, but save capacity for big orders late.
bid(s) {
  if (s.capacityLeft < s.size) return null;
  if (s.ordersLeft < 8 && s.size < 3) return null;
  return Math.min(s.ceiling, s.cost + 2);
}`;

// Build the visible state handed to one bot for one order. It contains
// only public information — never the opponent's current hidden bid.
export function visibleStateForBot(parts) {
  return {
    orderIndex: parts.order.orderIndex,
    ordersLeft: 30 - parts.order.orderIndex + 1,
    playingNumber: parts.playingNumber,
    size: parts.order.size,
    ceiling: parts.order.ceiling,
    cost: parts.cost,
    capacityLeft: parts.capacityLeft,
    opponentCapacityLeft: parts.opponentCapacityLeft,
    myScore: parts.myScore,
    opponentScore: parts.opponentScore,
    seat: parts.seat,
    tiePrioritySeat: 1,
    history: parts.history.slice(),
    rng: parts.rng,
  };
}
