// Node engine checks for BotArena. Run: node engine-tests.mjs
import assert from 'node:assert';
import { generateOrders, validateBid, runDuel, runPlaying, explainOrder } from './game/src/duel-engine.js';
import { ALL_BOTS, LEAGUE_BOTS, createBotRegistry, botNameById } from './game/src/bots.js';
import { canonicalDuelLogJson, duelLogHash, exportDuelLogJson, importDuelLogJson } from './game/src/duel-log.js';
import { runRoundRobin, leagueTable } from './game/src/leaderboard.js';
import { compareBotVersions } from './game/src/version-compare.js';

const reg = createBotRegistry();
const nameOf = (id) => botNameById(reg, id);
let passed = 0;
const check = (label, fn) => { fn(); passed++; console.log('ok -', label); };

check('30 orders, size 1-5, ceiling 8-28', () => {
  for (const seed of ['a', 'arena-8', 'xyz-123']) {
    const orders = generateOrders(seed);
    assert.equal(orders.length, 30);
    for (const o of orders) {
      assert.ok(o.size >= 1 && o.size <= 5, JSON.stringify(o));
      assert.ok(o.ceiling >= 8 && o.ceiling <= 28, JSON.stringify(o));
    }
  }
});

check('validity edges: bid=cost invalid, bid=ceiling valid, capacity, non-integer, over ceiling', () => {
  const order = { size: 2, ceiling: 20 }; // cost 6
  assert.equal(validateBid(6, order, 24).valid, false);
  assert.match(validateBid(6, order, 24).reason, /below cost|at or below/);
  assert.equal(validateBid(20, order, 24).valid, true);
  assert.equal(validateBid(21, order, 24).valid, false);
  assert.equal(validateBid(10, order, 1).valid, false);
  assert.match(validateBid(10, order, 1).reason, /capacity/);
  assert.equal(validateBid(10.5, order, 24).valid, false);
  assert.equal(validateBid(null, order, 24).reason, 'pass');
});

const fixedBot = (id, bid) => ({ id, name: id, blurb: '', bid: () => bid });

check('tie -> Seat 1 wins', () => {
  const orders = [{ orderIndex: 1, size: 1, ceiling: 20 }];
  const p = runPlaying(fixedBot('a', 10), fixedBot('b', 10), orders, 's', 1);
  assert.equal(p.entries[0].winnerSeat, 1);
  assert.equal(p.entries[0].profit, 7);
  assert.match(explainOrder(p.entries[0], (id) => id), /Tie 10=10 → Seat 1/);
});

check('no valid bid -> nobody spends or earns', () => {
  const orders = [{ orderIndex: 1, size: 5, ceiling: 8 }]; // cost 15 > ceiling
  const p = runPlaying(fixedBot('a', 8), fixedBot('b', null), orders, 's', 1);
  assert.equal(p.entries[0].winnerSeat, 0);
  assert.equal(p.seat1Score + p.seat2Score, 0);
  assert.equal(p.entries[0].seat1CapacityAfter, 24);
});

check('seat swap: same orders, capacity reset, totals = subtotals sum', () => {
  const d = runDuel(reg.get('taktik'), reg.get('marge'), 'arena-8');
  assert.equal(d.entries.length, 60);
  assert.deepEqual(d.playings[0].entries.map((e) => [e.size, e.ceiling]),
    d.playings[1].entries.map((e) => [e.size, e.ceiling]));
  assert.equal(d.playings[0].seat1BotId, 'taktik');
  assert.equal(d.playings[1].seat1BotId, 'marge');
  assert.equal(d.totalA, d.subtotals.playing1.botA + d.subtotals.playing2.botA);
  assert.equal(d.totalB, d.subtotals.playing1.botB + d.subtotals.playing2.botB);
  for (const e of d.entries) {
    assert.ok(e.seat1CapacityAfter >= 0 && e.seat1CapacityAfter <= 24);
    assert.ok(e.seat2CapacityAfter >= 0 && e.seat2CapacityAfter <= 24);
  }
  console.log('   arena-8:', d.resultText, 'hash', duelLogHash(d));
});

check('determinism: same seed+bots twice identical log+hash; different seed differs', () => {
  const d1 = runDuel(reg.get('zufall-fix'), reg.get('spiegel'), 'det-1');
  const d2 = runDuel(reg.get('zufall-fix'), reg.get('spiegel'), 'det-1');
  const d3 = runDuel(reg.get('zufall-fix'), reg.get('spiegel'), 'det-2');
  assert.equal(canonicalDuelLogJson(d1), canonicalDuelLogJson(d2));
  assert.equal(duelLogHash(d1), duelLogHash(d2));
  assert.notEqual(duelLogHash(d1), duelLogHash(d3));
});

check('at least 4 deterministic bots (6 league + v1/v2)', () => {
  assert.ok(LEAGUE_BOTS.length >= 4);
  assert.equal(ALL_BOTS.length, 8);
});

check('round-robin counts and league points', () => {
  const rr = runRoundRobin(LEAGUE_BOTS);
  assert.equal(rr.duelsPlayed, 15 * 8 * 2);
  const table = leagueTable(rr);
  for (const r of table) {
    assert.equal(r.played, 80);
    assert.equal(r.wins + r.draws + r.losses, 80);
    assert.equal(r.leaguePoints, r.wins * 3 + r.draws);
  }
  console.log('   league:', table.map((r) => `${r.name} ${r.leaguePoints}pts`).join(', '));
});

check('compare v1 vs v2: delta and changed orders non-empty', () => {
  const cmp = compareBotVersions(reg.get('taktik-v1'), reg.get('taktik-v2'),
    [reg.get('sprint'), reg.get('marge'), reg.get('spiegel')]);
  assert.equal(cmp.perOpponent.length, 3);
  assert.ok(cmp.changedOrders.length > 0);
  assert.equal(cmp.delta, cmp.totalY - cmp.totalX);
  console.log('  ', cmp.verdict, '| changed orders', cmp.changedOrders.length);
});

check('export -> import round-trip hash equal; malformed rejected', () => {
  const d = runDuel(reg.get('sprint'), reg.get('sparer'), 'round-trip');
  const { duel, logHash } = importDuelLogJson(exportDuelLogJson(d));
  assert.equal(logHash, duelLogHash(d));
  assert.equal(duel.entries.length, 60);
  assert.throws(() => importDuelLogJson('{"nope":1}'), /Import failed/);
  assert.throws(() => importDuelLogJson('not json'), /Import failed/);
  const tampered = exportDuelLogJson(d).replace('"totalA": ' + d.totalA, '"totalA": 9999');
  assert.throws(() => importDuelLogJson(tampered), /hash mismatch/);
});

console.log(`\nAll ${passed} engine checks passed.`);
