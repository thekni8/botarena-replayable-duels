// Duel log: canonical JSON, short hash, export/import of a full duel.
// Same seed + same bots => byte-identical canonical log and hash.

// Fixed field order, so the canonical form never depends on object layout.
export function canonicalDuelLog(duel) {
  return {
    format: 'botarena-duel-log/1',
    seed: duel.seed,
    botAId: duel.botAId, botBId: duel.botBId,
    botAName: duel.botAName, botBName: duel.botBName,
    orders: duel.orders.map((o) => ({ orderIndex: o.orderIndex, size: o.size, ceiling: o.ceiling })),
    entries: duel.entries.map((e) => ({
      playing: e.playing, orderIndex: e.orderIndex, size: e.size, ceiling: e.ceiling, cost: e.cost,
      seat1BotId: e.seat1BotId, seat2BotId: e.seat2BotId,
      seat1Bid: e.seat1Bid, seat1Valid: e.seat1Valid, seat1Reason: e.seat1Reason,
      seat2Bid: e.seat2Bid, seat2Valid: e.seat2Valid, seat2Reason: e.seat2Reason,
      winnerSeat: e.winnerSeat, winnerBotId: e.winnerBotId, profit: e.profit,
      seat1CapacityAfter: e.seat1CapacityAfter, seat2CapacityAfter: e.seat2CapacityAfter,
      seat1ScoreAfter: e.seat1ScoreAfter, seat2ScoreAfter: e.seat2ScoreAfter,
    })),
    subtotals: duel.subtotals,
    totalA: duel.totalA, totalB: duel.totalB,
    winnerBotId: duel.winnerBotId, resultText: duel.resultText,
  };
}

export function canonicalDuelLogJson(duel) {
  return JSON.stringify(canonicalDuelLog(duel));
}

// FNV-1a over the canonical JSON, two passes -> 12 hex chars.
export function duelLogHash(duel) {
  const text = canonicalDuelLogJson(duel);
  const pass = (seed) => {
    let h = seed >>> 0;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  };
  return (pass(0x811c9dc5) + pass(0x01000193)).slice(0, 12);
}

// Export: pretty JSON of the full duel log, hash included for checking.
export function exportDuelLogJson(duel) {
  return JSON.stringify({ ...canonicalDuelLog(duel), logHash: duelLogHash(duel) }, null, 2);
}

// Import: validate shape, recompute the hash, reject anything malformed.
export function importDuelLogJson(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('Import failed: not valid JSON.'); }
  const bad = (why) => { throw new Error('Import failed: ' + why); };
  if (!data || typeof data !== 'object') bad('top level must be an object.');
  if (data.format !== 'botarena-duel-log/1') bad('format must be "botarena-duel-log/1".');
  if (typeof data.seed !== 'string' || !data.botAId || !data.botBId) bad('seed and bot ids are required.');
  if (!Array.isArray(data.orders) || data.orders.length !== 30) bad('orders must list exactly 30 orders.');
  if (!Array.isArray(data.entries) || data.entries.length !== 60) bad('entries must list 60 orders (2 playings x 30).');
  for (const o of data.orders) {
    if (!(o.size >= 1 && o.size <= 5) || !(o.ceiling >= 8 && o.ceiling <= 28))
      bad('an order has size/ceiling outside 1-5 / 8-28.');
  }
  for (const e of data.entries) {
    if (![0, 1, 2].includes(e.winnerSeat)) bad('an entry has an invalid winnerSeat.');
    if (typeof e.profit !== 'number' || typeof e.cost !== 'number') bad('an entry is missing profit/cost.');
  }
  const duel = { ...data, playings: [1, 2].map((p) => ({ playing: p, entries: data.entries.filter((e) => e.playing === p) })) };
  const hash = duelLogHash(duel);
  if (data.logHash && data.logHash !== hash)
    bad(`log hash mismatch (file says ${data.logHash}, contents hash to ${hash}).`);
  return { duel, logHash: hash };
}
