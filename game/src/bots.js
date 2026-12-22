// Built-in bots: six league strategies plus Taktik v1/v2 for comparison.
// Every bot is a pure function of visible state + its seeded rng stream.

function canBid(s) {
  return s.capacityLeft >= s.size && s.ceiling > s.cost;
}

// Sprint: cheapest legal bid — wins volume, earns thin margins.
export const BOT_SPRINT = {
  id: 'sprint', name: 'Sprint', blurb: 'Bids cost+1. Wins almost everything, earns almost nothing per order.',
  bid(s) { return canBid(s) ? s.cost + 1 : null; },
};

// Marge: margin hunter — bids just under the ceiling, passes thin orders.
export const BOT_MARGE = {
  id: 'marge', name: 'Marge', blurb: 'Bids near the ceiling; passes when the margin is thin.',
  bid(s) {
    if (!canBid(s) || s.ceiling - s.cost < 4) return null;
    return s.ceiling - (s.size >= 4 ? 2 : 1);
  },
};

// Adaptive margin shared by Taktik (league) and Taktik v2.
function taktikAdaptiveBid(s) {
  if (!canBid(s)) return null;
  const capacityPerOrder = s.capacityLeft / Math.max(1, s.ordersLeft);
  let margin;
  if (s.ordersLeft <= 5) margin = 1;                    // endgame: dump capacity
  else if (capacityPerOrder > 1.6) margin = 2;          // capacity plentiful: compete
  else if (capacityPerOrder > 1.0) margin = 4;          // balanced
  else margin = 7;                                      // capacity scarce: be picky
  if (s.ceiling - s.cost < margin && s.ordersLeft > 5) return null;
  return Math.min(s.ceiling, s.cost + margin);
}

export const BOT_TAKTIK = {
  id: 'taktik', name: 'Taktik', blurb: 'Margin adapts to capacity left vs orders left; dumps capacity late.',
  bid: taktikAdaptiveBid,
};

// Zufall-fix: seeded pseudo-random valid bid; same seed, same bids.
export const BOT_ZUFALL_FIX = {
  id: 'zufall-fix', name: 'Zufall-fix', blurb: 'Seeded random bid in (cost, ceiling]; sometimes passes.',
  bid(s) {
    if (!canBid(s)) return null;
    if (s.rng() < 0.15) return null;
    return s.cost + 1 + Math.floor(s.rng() * (s.ceiling - s.cost));
  },
};

// Sparer (hoarder): only high ceiling-per-unit orders, then bids hard.
export const BOT_SPARER = {
  id: 'sparer', name: 'Sparer', blurb: 'Hoards capacity; strikes only on rich ceiling-per-unit orders.',
  bid(s) {
    if (!canBid(s)) return null;
    const rich = s.ceiling / s.size >= 6.5 || s.ordersLeft <= 4;
    return rich ? Math.min(s.ceiling, s.cost + 2) : null;
  },
};

// Spiegel (mirror-reader): undercuts the opponent's recent revealed level.
export const BOT_SPIEGEL = {
  id: 'spiegel', name: 'Spiegel', blurb: 'Reads revealed opponent bids and undercuts their recent level by 1.',
  bid(s) {
    if (!canBid(s)) return null;
    const oppBids = s.history
      .map((h) => (s.seat === 1 ? (h.seat2Valid ? h.seat2Bid : null) : (h.seat1Valid ? h.seat1Bid : null)))
      .filter((b) => b !== null)
      .slice(-5);
    if (oppBids.length === 0) return Math.min(s.ceiling, s.cost + 3);
    const recentLevel = Math.round(oppBids.reduce((a, b) => a + b, 0) / oppBids.length);
    const undercut = recentLevel - 1;
    if (undercut <= s.cost) return s.cost + 1 <= s.ceiling ? s.cost + 1 : null;
    return Math.min(s.ceiling, undercut);
  },
};

// Version pair for the comparison screen: fixed margin vs adaptive.
export const BOT_TAKTIK_V1 = {
  id: 'taktik-v1', name: 'Taktik v1', blurb: 'Version 1: fixed margin of 4 on every order.',
  bid(s) { return canBid(s) ? Math.min(s.ceiling, s.cost + 4) : null; },
};

export const BOT_TAKTIK_V2 = {
  id: 'taktik-v2', name: 'Taktik v2', blurb: 'Version 2: adaptive margin by capacity pressure + endgame dump.',
  bid: taktikAdaptiveBid,
};

export const LEAGUE_BOTS = [BOT_SPRINT, BOT_MARGE, BOT_TAKTIK, BOT_ZUFALL_FIX, BOT_SPARER, BOT_SPIEGEL];
export const ALL_BOTS = [...LEAGUE_BOTS, BOT_TAKTIK_V1, BOT_TAKTIK_V2];

export function createBotRegistry() {
  return new Map(ALL_BOTS.map((bot) => [bot.id, bot]));
}

export function botNameById(registry, id) {
  return registry.get(id)?.name ?? id;
}
