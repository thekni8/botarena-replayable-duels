// Duel engine: seeded orders, hidden bids, Seat-1 tie priority, seat swap.
// Pure and deterministic — seeded rng only, no clock or ambient randomness.
import { visibleStateForBot } from './bot-interface.js';

export const ORDERS_PER_PLAYING = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_PRIORITY_SEAT = 1;

// xmur3-style string hash -> 32-bit seed for mulberry32.
export function hashSeedString(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

export function seededRng(seedText) {
  let state = hashSeedString(String(seedText));
  return function nextSeededRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The one 30-order sequence both playings share. Size 1-5, ceiling 8-28.
export function generateOrders(seed) {
  const rng = seededRng('orders:' + seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_PLAYING; i++) {
    orders.push({
      orderIndex: i + 1,
      size: 1 + Math.floor(rng() * 5),
      ceiling: 8 + Math.floor(rng() * 21),
    });
  }
  return orders;
}

// A bid is valid only if integer, > cost (3*size), <= ceiling, capacity fits.
export function validateBid(bid, order, capacityLeft) {
  const cost = COST_PER_UNIT * order.size;
  if (bid === null || bid === undefined) return { bid: null, valid: false, reason: 'pass' };
  if (!Number.isInteger(bid)) return { bid, valid: false, reason: 'non-integer bid' };
  if (capacityLeft < order.size)
    return { bid, valid: false, reason: `not enough capacity (${capacityLeft} < size ${order.size})` };
  if (bid <= cost) return { bid, valid: false, reason: `at or below cost (${bid} <= ${cost})` };
  if (bid > order.ceiling) return { bid, valid: false, reason: `over ceiling (${bid} > ${order.ceiling})` };
  return { bid, valid: true, reason: 'valid' };
}

// One playing: seat1Bot sits in Seat 1 (wins ties), seat2Bot in Seat 2.
export function runPlaying(seat1Bot, seat2Bot, orders, seed, playingNumber) {
  const seats = [
    { seat: 1, bot: seat1Bot, capacityLeft: START_CAPACITY, score: 0 },
    { seat: 2, bot: seat2Bot, capacityLeft: START_CAPACITY, score: 0 },
  ];
  // Bot rng streams derive from seed+botId+playing, never from seat,
  // so the seat swap in playing 2 is fair and reproducible.
  const rngByBotId = new Map(
    seats.map((s) => [s.bot.id, seededRng(`bot:${seed}:${s.bot.id}:playing${playingNumber}`)]),
  );
  const entries = [];
  const history = [];
  for (const order of orders) {
    const cost = COST_PER_UNIT * order.size;
    const checked = seats.map((s, i) => {
      const visible = visibleStateForBot({
        order, cost, seat: s.seat, playingNumber,
        capacityLeft: s.capacityLeft,
        opponentCapacityLeft: seats[1 - i].capacityLeft,
        myScore: s.score, opponentScore: seats[1 - i].score,
        history, rng: rngByBotId.get(s.bot.id),
      });
      let rawBid = null;
      try { rawBid = s.bot.bid(visible); } catch { rawBid = null; }
      return validateBid(rawBid, order, s.capacityLeft);
    });
    // Lowest valid bid wins; equal valid bids go to Seat 1 (fixed priority).
    let winnerSeat = 0;
    if (checked[0].valid && checked[1].valid)
      winnerSeat = checked[1].bid < checked[0].bid ? 2 : 1;
    else if (checked[0].valid) winnerSeat = 1;
    else if (checked[1].valid) winnerSeat = 2;

    let profit = 0;
    if (winnerSeat > 0) {
      const winner = seats[winnerSeat - 1];
      profit = checked[winnerSeat - 1].bid - cost;
      winner.capacityLeft -= order.size;
      winner.score += profit;
    }
    const entry = {
      playing: playingNumber,
      orderIndex: order.orderIndex,
      size: order.size,
      ceiling: order.ceiling,
      cost,
      seat1BotId: seat1Bot.id, seat2BotId: seat2Bot.id,
      seat1Bid: checked[0].bid, seat1Valid: checked[0].valid, seat1Reason: checked[0].reason,
      seat2Bid: checked[1].bid, seat2Valid: checked[1].valid, seat2Reason: checked[1].reason,
      winnerSeat,
      winnerBotId: winnerSeat ? seats[winnerSeat - 1].bot.id : null,
      profit,
      seat1CapacityAfter: seats[0].capacityLeft,
      seat2CapacityAfter: seats[1].capacityLeft,
      seat1ScoreAfter: seats[0].score,
      seat2ScoreAfter: seats[1].score,
    };
    entries.push(entry);
    history.push(entry);
  }
  return {
    playing: playingNumber,
    seat1BotId: seat1Bot.id, seat2BotId: seat2Bot.id,
    seat1Score: seats[0].score, seat2Score: seats[1].score,
    entries,
  };
}

// A duel: same orders twice, seats swapped, capacity reset each playing.
export function runDuel(botA, botB, seed) {
  const orders = generateOrders(seed);
  const playing1 = runPlaying(botA, botB, orders, seed, 1);
  const playing2 = runPlaying(botB, botA, orders, seed, 2);
  const totalA = playing1.seat1Score + playing2.seat2Score;
  const totalB = playing1.seat2Score + playing2.seat1Score;
  return {
    seed: String(seed),
    botAId: botA.id, botBId: botB.id,
    botAName: botA.name, botBName: botB.name,
    orders,
    playings: [playing1, playing2],
    entries: [...playing1.entries, ...playing2.entries],
    subtotals: {
      playing1: { botA: playing1.seat1Score, botB: playing1.seat2Score },
      playing2: { botA: playing2.seat2Score, botB: playing2.seat1Score },
    },
    totalA, totalB,
    winnerBotId: totalA === totalB ? null : totalA > totalB ? botA.id : botB.id,
    resultText: totalA === totalB
      ? `Draw ${totalA}–${totalB}`
      : `${totalA > totalB ? botA.name : botB.name} wins ${Math.max(totalA, totalB)}–${Math.min(totalA, totalB)}`,
  };
}

// Plain-words why for one revealed order (replay screen).
export function explainOrder(entry, nameOf) {
  const n1 = nameOf(entry.seat1BotId), n2 = nameOf(entry.seat2BotId);
  const show = (bid, valid, reason) =>
    bid === null ? 'passed' : valid ? `bid ${bid}` : `bid ${bid} invalid (${reason})`;
  if (entry.winnerSeat === 0) {
    if (entry.ceiling <= entry.cost)
      return `No valid bid: ceiling ${entry.ceiling} ≤ cost ${entry.cost} for size ${entry.size} — order goes to nobody.`;
    return `No valid bid — ${n1} ${show(entry.seat1Bid, entry.seat1Valid, entry.seat1Reason)}, ${n2} ${show(entry.seat2Bid, entry.seat2Valid, entry.seat2Reason)}. Nobody spends or earns.`;
  }
  const winnerName = entry.winnerSeat === 1 ? n1 : n2;
  const winBid = entry.winnerSeat === 1 ? entry.seat1Bid : entry.seat2Bid;
  if (entry.seat1Valid && entry.seat2Valid && entry.seat1Bid === entry.seat2Bid)
    return `Tie ${entry.seat1Bid}=${entry.seat2Bid} → Seat 1 priority: ${winnerName} wins, earns ${winBid}−${entry.cost}=+${entry.profit}.`;
  if (entry.seat1Valid && entry.seat2Valid) {
    const loseBid = entry.winnerSeat === 1 ? entry.seat2Bid : entry.seat1Bid;
    const loserName = entry.winnerSeat === 1 ? n2 : n1;
    return `${winnerName} bid ${winBid} < ${loserName} ${loseBid} → ${winnerName} wins, earns ${winBid}−${entry.cost}=+${entry.profit}.`;
  }
  const loserName = entry.winnerSeat === 1 ? n2 : n1;
  const loserShow = entry.winnerSeat === 1
    ? show(entry.seat2Bid, entry.seat2Valid, entry.seat2Reason)
    : show(entry.seat1Bid, entry.seat1Valid, entry.seat1Reason);
  return `Only ${winnerName} bid valid (${winBid}); ${loserName} ${loserShow} → ${winnerName} earns ${winBid}−${entry.cost}=+${entry.profit}.`;
}
