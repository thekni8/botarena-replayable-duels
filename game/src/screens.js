// Screens: Arena live duel, Replay, Leaderboard, Version comparison,
// Developer — all driven by the real duel engine. Deterministic ?shot=
// scenes (arena|replay|league|compare) render fixed states for screenshots.
import { runDuel, explainOrder } from './duel-engine.js';
import { ALL_BOTS, LEAGUE_BOTS, createBotRegistry, botNameById } from './bots.js';
import { BOT_INTERFACE_DOC, EXAMPLE_BOT_SNIPPET } from './bot-interface.js';
import { duelLogHash, exportDuelLogJson, importDuelLogJson } from './duel-log.js';
import { runRoundRobin, leagueTable, LEAGUE_SEEDS } from './leaderboard.js';
import { compareBotVersions, COMPARE_SEEDS } from './version-compare.js';

const registry = createBotRegistry();
const nameOf = (id) => botNameById(registry, id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const params = new URLSearchParams(location.search);

const state = {
  tab: 'arena',
  arena: { aId: 'taktik', bId: 'marge', seed: 'arena-8', step: 0, playing: false, speed: 700, seedCounter: 8 },
  replay: { duel: null, step: 1, playing: false },
  league: null,
  compare: { xId: 'taktik-v1', yId: 'taktik-v2', result: null },
  devMessage: '',
};
let playTimer = null;

function arenaDuel() {
  return runDuel(registry.get(state.arena.aId), registry.get(state.arena.bId), state.arena.seed);
}
function stopPlaying() {
  state.arena.playing = false; state.replay.playing = false;
  if (playTimer) { clearInterval(playTimer); playTimer = null; }
}

// Totals after `step` revealed entries (step 0..60), per bot A/B of the duel.
function totalsAfterStep(duel, step) {
  let totalA = 0, totalB = 0;
  for (let i = 0; i < step; i++) {
    const e = duel.entries[i];
    if (e.winnerBotId === duel.botAId) totalA += e.profit;
    else if (e.winnerBotId === duel.botBId) totalB += e.profit;
  }
  return { totalA, totalB };
}

function botOptions(selectedId) {
  return ALL_BOTS.map((b) => `<option value="${b.id}"${b.id === selectedId ? ' selected' : ''}>${esc(b.name)}</option>`).join('');
}

// One bot panel for a revealed entry; side = 'A' (amber) or 'B' (teal).
function botPanel(duel, entry, side, totalSoFar) {
  const botId = side === 'A' ? duel.botAId : duel.botBId;
  const seat = entry ? (entry.seat1BotId === botId ? 1 : 2) : (side === 'A' ? 1 : 2);
  const bid = entry ? (seat === 1 ? entry.seat1Bid : entry.seat2Bid) : null;
  const valid = entry ? (seat === 1 ? entry.seat1Valid : entry.seat2Valid) : false;
  const reason = entry ? (seat === 1 ? entry.seat1Reason : entry.seat2Reason) : '';
  const capacity = entry ? (seat === 1 ? entry.seat1CapacityAfter : entry.seat2CapacityAfter) : 24;
  const isWinner = entry && entry.winnerBotId === botId;
  const bidText = !entry ? '—' : bid === null ? 'PASS' : String(bid);
  const bidNote = !entry ? 'waiting' : bid === null ? 'passed' : valid ? 'valid bid' : `invalid: ${reason}`;
  return `<section class="bot-panel ${side === 'A' ? 'amber' : 'teal'}${isWinner ? ' winner' : ''}">
    ${isWinner ? '<div class="crown" title="winner">♛</div>' : ''}
    <div class="seat-tag">SEAT ${seat}${seat === 1 ? ' · WINS TIES' : ''}</div>
    <div class="bot-name">${esc(nameOf(botId))}</div>
    <div class="bid-label">HIDDEN BID REVEALED</div>
    <div class="bid-stamp">${bidText}</div>
    <div class="profit">${isWinner ? `+${entry.profit} pts` : esc(bidNote)}</div>
    <div class="stat-row"><span>Capacity</span><span>${capacity}/24</span></div>
    <div class="cap-bar"><div class="cap-fill" style="width:${(capacity / 24) * 100}%"></div></div>
    <div class="stat-row"><span>Score so far</span><span>${totalSoFar} pts</span></div>
  </section>`;
}

function orderCard(entry, fallbackOrder, playing, orderIndex) {
  const o = entry ?? fallbackOrder;
  return `<section class="order-card">
    <div class="order-no">PLAYING ${playing}/2 · ORDER ${orderIndex}/30</div>
    <div class="pips">${'▮'.repeat(o.size)}${'▯'.repeat(5 - o.size)}</div>
    <div class="order-big">${o.size} unit${o.size > 1 ? 's' : ''}</div>
    <div class="order-sub">ceiling ${o.ceiling} pts · cost ${3 * o.size} pts</div>
    <div class="order-sub">lowest valid bid wins · Tie → Seat 1</div>
  </section>`;
}

function renderArena() {
  const duel = arenaDuel();
  const step = state.arena.step;
  const entry = step > 0 ? duel.entries[step - 1] : null;
  const next = duel.entries[Math.min(step, 59)];
  const playing = entry ? entry.playing : 1;
  const orderIndex = entry ? entry.orderIndex : 1;
  const totals = totalsAfterStep(duel, step);
  const hash = duelLogHash(duel);
  const p1SoFar = totalsAfterStep(duel, Math.min(step, 30));
  const p2SoFar = { totalA: totals.totalA - p1SoFar.totalA, totalB: totals.totalB - p1SoFar.totalB };
  const history = duel.entries.slice(Math.max(0, step - 5), step).map((e) =>
    `P${e.playing} #${e.orderIndex} size${e.size} ceil${e.ceiling} bids ${e.seat1Bid ?? 'pass'}/${e.seat2Bid ?? 'pass'} → ${e.winnerBotId ? nameOf(e.winnerBotId) + ' +' + e.profit : 'nobody'}`,
  ).join(' &nbsp;·&nbsp; ');
  return `
  <div class="controls">
    <label>Bot A <select id="arena-a">${botOptions(state.arena.aId)}</select></label>
    <label>Bot B <select id="arena-b">${botOptions(state.arena.bId)}</select></label>
    <label>Seed <input type="text" id="arena-seed" value="${esc(state.arena.seed)}" size="12"></label>
    <button class="act" id="arena-new-seed">Next seed</button>
    <button class="act primary" id="arena-play">${state.arena.playing ? 'Pause' : '▶ Play'}</button>
    <button class="act" id="arena-back">◀ Step</button>
    <button class="act" id="arena-fwd">Step ▶</button>
    <button class="act" id="arena-reset">Reset</button>
    <label>Speed <select id="arena-speed">
      ${[1200, 700, 300].map((ms) => `<option value="${ms}"${state.arena.speed === ms ? ' selected' : ''}>${ms === 1200 ? 'slow' : ms === 700 ? 'normal' : 'fast'}</option>`).join('')}
    </select></label>
    <span class="seed-hash">seed ${esc(duel.seed)} · log hash <span class="hash">${hash}</span></span>
  </div>
  <div class="duel-grid">
    ${botPanel(duel, entry, 'A', totals.totalA)}
    ${orderCard(entry, next, playing, orderIndex)}
    ${botPanel(duel, entry, 'B', totals.totalB)}
  </div>
  <div class="rules-strip">30 orders · size 1–5 · ceiling 8–28 · capacity 24 each playing · bid must beat cost 3×size ·
    lowest valid bid wins · <b>Tie → Seat 1</b> · same orders twice, seats swapped ·
    Playing 1 so far: ${esc(nameOf(duel.botAId))} ${p1SoFar.totalA} – ${p1SoFar.totalB} ${esc(nameOf(duel.botBId))} ·
    Playing 2 so far: ${p2SoFar.totalA} – ${p2SoFar.totalB} · step ${step}/60
    ${step === 60 ? `· <b>${esc(duel.resultText)}</b>` : ''}</div>
  <div class="strip">${duel.entries.map((e, i) =>
    `<button data-jump="${i + 1}" title="P${e.playing} order ${e.orderIndex}" class="${i + 1 === step ? 'current ' : ''}${e.winnerBotId === duel.botAId ? 'won-a' : e.winnerBotId === duel.botBId ? 'won-b' : i < step ? 'nobody' : ''}"></button>`).join('')}</div>
  <div class="history-line">${history || 'Press Play or Step ▶ — bids stay hidden until each order is revealed.'}</div>`;
}

function renderReplay() {
  if (!state.replay.duel) state.replay.duel = arenaDuel();
  const duel = state.replay.duel;
  const step = Math.min(60, Math.max(1, state.replay.step));
  const entry = duel.entries[step - 1];
  const totals = totalsAfterStep(duel, step);
  const hash = duelLogHash(duel);
  // Re-run check: recompute from seed+bots and compare hashes.
  let rerun = 'imported log — hash verified on import';
  if (registry.has(duel.botAId) && registry.has(duel.botBId)) {
    const again = runDuel(registry.get(duel.botAId), registry.get(duel.botBId), duel.seed);
    rerun = duelLogHash(again) === hash ? 're-run check ✓ identical hash' : 're-run check ✗ MISMATCH';
  }
  return `
  <div class="seed-hash big">seed ${esc(duel.seed)} · log hash <span class="hash">${hash}</span></div>
  <div class="controls">
    <span><b>${esc(nameOf(duel.botAId))}</b> vs <b>${esc(nameOf(duel.botBId))}</b> · ${rerun} · Tie → Seat 1</span>
    <button class="act" id="replay-from-arena">Use Arena duel</button>
  </div>
  <div class="duel-grid">
    ${botPanel(duel, entry, 'A', totals.totalA)}
    ${orderCard(entry, entry, entry.playing, entry.orderIndex)}
    ${botPanel(duel, entry, 'B', totals.totalB)}
  </div>
  <div class="why-banner">Step ${step}/60 — ${esc(explainOrder(entry, nameOf))}</div>
  <div class="controls">
    <button class="act" id="replay-prev">◀ Prev</button>
    <input type="range" id="replay-slider" min="1" max="60" value="${step}">
    <button class="act" id="replay-next">Next ▶</button>
    <button class="act primary" id="replay-play">${state.replay.playing ? 'Pause' : '▶ Play replay'}</button>
  </div>
  <div class="result-banner">${esc(duel.resultText)} · Playing 1: ${duel.subtotals.playing1.botA}–${duel.subtotals.playing1.botB} · Playing 2: ${duel.subtotals.playing2.botA}–${duel.subtotals.playing2.botB}</div>`;
}

function renderLeague() {
  if (!state.league) state.league = runRoundRobin(LEAGUE_BOTS);
  const table = leagueTable(state.league);
  const matrixHead = LEAGUE_BOTS.map((b) => `<th>${esc(b.name.slice(0, 4))}</th>`).join('');
  const matrixRows = LEAGUE_BOTS.map((a) => `<tr><td>${esc(a.name)}</td>${LEAGUE_BOTS.map((b) => {
    if (a.id === b.id) return '<td>—</td>';
    const c = state.league.matrix.get(a.id + '|' + b.id);
    return `<td>${c.wins}-${c.draws}-${c.losses}</td>`;
  }).join('')}</tr>`).join('');
  return `
  <div class="controls"><span><b>Round-robin league:</b> ${LEAGUE_BOTS.length} bots, every pair in both seat orders,
    ${LEAGUE_SEEDS.length} seeds per pairing (${LEAGUE_SEEDS.join(', ')}) = ${state.league.duelsPlayed} duels.
    League points 3 win / 1 draw. Tie → Seat 1.</span>
    <button class="act" id="league-recompute">Recompute</button></div>
  <div class="two-col">
    <section class="card"><h2>League table</h2>
      <table><tr><th># Bot</th><th>W</th><th>D</th><th>L</th><th>Pts</th><th>Avg score</th><th>Orders won</th></tr>
      ${table.map((r, i) => `<tr class="${i === 0 ? 'rank-1' : ''}"><td>${i + 1}. ${esc(r.name)}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td><td><b>${r.leaguePoints}</b></td><td>${r.avgScore.toFixed(1)}</td><td>${r.ordersWon}</td></tr>`).join('')}
      </table></section>
    <section class="card"><h2>Pairwise W-D-L (row vs column)</h2>
      <table class="compact"><tr><th>Bot</th>${matrixHead}</tr>${matrixRows}</table>
      <p class="muted small">Each cell: 16 duels (8 seeds × both seat orders). Same seeds every recompute — identical table.</p></section>
  </div>`;
}

function compareOpponents(xId, yId) {
  const preferred = ['sprint', 'marge', 'spiegel', 'sparer', 'zufall-fix', 'taktik'];
  return preferred.filter((id) => id !== xId && id !== yId).slice(0, 3).map((id) => registry.get(id));
}

function renderCompare() {
  const { xId, yId } = state.compare;
  const result = compareBotVersions(registry.get(xId), registry.get(yId), compareOpponents(xId, yId));
  state.compare.result = result;
  const changed = result.changedOrders;
  return `
  <div class="controls">
    <label>Version X <select id="compare-x">${botOptions(xId)}</select></label>
    <label>Version Y <select id="compare-y">${botOptions(yId)}</select></label>
    <span>same 3 opponents · same seeds (${COMPARE_SEEDS.join(', ')}) · Tie → Seat 1</span>
  </div>
  <div class="delta-banner">${esc(result.botY.name)} vs ${esc(result.botX.name)}:
    <span class="delta">${result.delta >= 0 ? '+' : ''}${result.delta} pts</span>
    over ${result.duelsEach} duels each · ${changed.length} orders changed</div>
  <div class="two-col">
    <section class="card"><h2>Per opponent (total pts, ${COMPARE_SEEDS.length} seeds)</h2>
      <table><tr><th>Opponent</th><th>${esc(result.botX.name)}</th><th>${esc(result.botY.name)}</th><th>Delta</th><th>X record</th><th>Y record</th></tr>
      ${result.perOpponent.map((r) => `<tr><td>${esc(r.opponentName)}</td><td>${r.scoreX}</td><td>${r.scoreY}</td><td><b>${r.delta >= 0 ? '+' : ''}${r.delta}</b></td><td>${r.recordX}</td><td>${r.recordY}</td></tr>`).join('')}
      <tr><td><b>Total</b></td><td><b>${result.totalX}</b></td><td><b>${result.totalY}</b></td><td><b>${result.delta >= 0 ? '+' : ''}${result.delta}</b></td><td>${result.winsX}W ${result.drawsX}D</td><td>${result.winsY}W ${result.drawsY}D</td></tr>
      </table></section>
    <section class="card"><h2>Changed orders (${changed.length}) — winner or profit differed</h2>
      <div class="changed-list">${changed.slice(0, 60).map((c) =>
        `<div>${esc(c.seed)} vs ${esc(c.opponentName)} P${c.playing} #${c.orderIndex} size${c.size} ceil${c.ceiling} · X bid ${c.xBid ?? 'pass'} → ${c.xOutcome} +${c.xProfit} · Y bid ${c.yBid ?? 'pass'} → ${c.yOutcome} +${c.yProfit}</div>`).join('')}
      </div></section>
  </div>
  <div class="dev-strip">Developer: bid(visibleState) -&gt; integer bid | null · export/import full duel log JSON · seed + log hash prove a replay</div>`;
}

function renderDeveloper() {
  const duel = arenaDuel();
  return `
  <div class="two-col">
    <section class="card"><h2>Bot interface — add your own bot</h2>
      <pre>${esc(BOT_INTERFACE_DOC)}</pre>
      <pre>${esc(EXAMPLE_BOT_SNIPPET)}</pre>
      <p class="small">Steps: 1) write the object above, 2) add it to the bot registry in
      <b>src/bots.js</b>, 3) it appears in Arena, Replay, league and comparison.
      Validity: integer, cost &lt; bid ≤ ceiling, capacity ≥ size — otherwise treated as a pass with the reason logged.
      Tie → Seat 1. Use only <b>visibleState.rng</b> for randomness so replays stay identical.</p>
    </section>
    <section class="card"><h2>Export / import duel log (JSON)</h2>
      <p class="small">Current Arena duel: ${esc(nameOf(duel.botAId))} vs ${esc(nameOf(duel.botBId))},
      seed ${esc(duel.seed)}, log hash <b>${duelLogHash(duel)}</b></p>
      <textarea id="dev-export" readonly>${esc(exportDuelLogJson(duel))}</textarea>
      <div class="controls">
        <button class="act primary" id="dev-download">Download JSON</button>
        <button class="act" id="dev-copy">Copy</button>
      </div>
      <textarea id="dev-import" placeholder="Paste a duel log JSON here to import it into Replay…"></textarea>
      <div class="controls">
        <button class="act primary" id="dev-import-btn">Import into Replay</button>
        <label class="act" style="cursor:pointer">Import file <input type="file" id="dev-file" accept=".json,application/json" hidden></label>
      </div>
      <div id="dev-msg">${state.devMessage}</div>
    </section>
  </div>`;
}

const SCREENS = [
  ['arena', '1 Arena'], ['replay', '2 Replay'], ['league', '3 Leaderboard'],
  ['compare', '4 Compare versions'], ['developer', '5 Developer'],
];
const RENDER = { arena: renderArena, replay: renderReplay, league: renderLeague, compare: renderCompare, developer: renderDeveloper };

function render() {
  document.getElementById('tabs').innerHTML = SCREENS.map(([id, label]) =>
    `<button data-tab="${id}" class="${state.tab === id ? 'active' : ''}">${label}</button>`).join('');
  document.getElementById('app').innerHTML = RENDER[state.tab]();
  bind();
}

function startTimer(stepFn) {
  if (playTimer) clearInterval(playTimer);
  playTimer = setInterval(stepFn, state.arena.speed);
}

function bind() {
  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    stopPlaying(); state.tab = b.dataset.tab; render();
  }));
  const on = (id, event, fn) => { const el = document.getElementById(id); if (el) el.addEventListener(event, fn); };

  on('arena-a', 'change', (e) => { state.arena.aId = e.target.value; state.arena.step = 0; render(); });
  on('arena-b', 'change', (e) => { state.arena.bId = e.target.value; state.arena.step = 0; render(); });
  on('arena-seed', 'change', (e) => { state.arena.seed = e.target.value.trim() || 'arena-8'; state.arena.step = 0; render(); });
  on('arena-new-seed', 'click', () => {
    state.arena.seedCounter += 1;
    state.arena.seed = 'arena-' + state.arena.seedCounter;
    state.arena.step = 0; render();
  });
  on('arena-speed', 'change', (e) => { state.arena.speed = Number(e.target.value); });
  on('arena-fwd', 'click', () => { state.arena.step = Math.min(60, state.arena.step + 1); render(); });
  on('arena-back', 'click', () => { state.arena.step = Math.max(0, state.arena.step - 1); render(); });
  on('arena-reset', 'click', () => { stopPlaying(); state.arena.step = 0; render(); });
  on('arena-play', 'click', () => {
    if (state.arena.playing) { stopPlaying(); render(); return; }
    if (state.arena.step >= 60) state.arena.step = 0;
    state.arena.playing = true; render();
    startTimer(() => {
      state.arena.step = Math.min(60, state.arena.step + 1);
      if (state.arena.step >= 60) stopPlaying();
      render();
    });
  });
  document.querySelectorAll('[data-jump]').forEach((b) => b.addEventListener('click', () => {
    stopPlaying(); state.arena.step = Number(b.dataset.jump); render();
  }));

  on('replay-from-arena', 'click', () => { state.replay.duel = arenaDuel(); state.replay.step = 1; render(); });
  on('replay-prev', 'click', () => { state.replay.step = Math.max(1, state.replay.step - 1); render(); });
  on('replay-next', 'click', () => { state.replay.step = Math.min(60, state.replay.step + 1); render(); });
  on('replay-slider', 'input', (e) => { state.replay.step = Number(e.target.value); render(); });
  on('replay-play', 'click', () => {
    if (state.replay.playing) { stopPlaying(); render(); return; }
    if (state.replay.step >= 60) state.replay.step = 1;
    state.replay.playing = true; render();
    startTimer(() => {
      state.replay.step = Math.min(60, state.replay.step + 1);
      if (state.replay.step >= 60) stopPlaying();
      render();
    });
  });

  on('league-recompute', 'click', () => { state.league = runRoundRobin(LEAGUE_BOTS); render(); });
  on('compare-x', 'change', (e) => { state.compare.xId = e.target.value; render(); });
  on('compare-y', 'change', (e) => { state.compare.yId = e.target.value; render(); });

  on('dev-download', 'click', () => {
    const duel = arenaDuel();
    const blob = new Blob([exportDuelLogJson(duel)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `botarena-duel-${duel.seed}-${duelLogHash(duel)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });
  on('dev-copy', 'click', async () => {
    const box = document.getElementById('dev-export');
    box.select();
    try { await navigator.clipboard.writeText(box.value); state.devMessage = '<span class="msg-ok">Copied duel log JSON.</span>'; }
    catch { state.devMessage = '<span class="msg-ok">Selected — press Ctrl+C to copy.</span>'; }
    render();
  });
  const doImport = (text) => {
    try {
      const { duel, logHash } = importDuelLogJson(text);
      state.replay.duel = duel; state.replay.step = 1; state.tab = 'replay';
      state.devMessage = `<span class="msg-ok">Imported ✓ log hash ${logHash}</span>`;
    } catch (err) {
      state.devMessage = `<span class="msg-err">${esc(err.message)}</span>`;
    }
    render();
  };
  on('dev-import-btn', 'click', () => doImport(document.getElementById('dev-import').value));
  on('dev-file', 'change', async (e) => { if (e.target.files[0]) doImport(await e.target.files[0].text()); });
}

document.addEventListener('keydown', (e) => {
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '')) return;
  if (e.key >= '1' && e.key <= '5') { stopPlaying(); state.tab = SCREENS[Number(e.key) - 1][0]; render(); }
  else if (e.key === ' ') { e.preventDefault(); document.getElementById(state.tab === 'replay' ? 'replay-play' : 'arena-play')?.click(); }
  else if (e.key === 'ArrowRight') document.getElementById(state.tab === 'replay' ? 'replay-next' : 'arena-fwd')?.click();
  else if (e.key === 'ArrowLeft') document.getElementById(state.tab === 'replay' ? 'replay-prev' : 'arena-back')?.click();
});

// Deterministic screenshot scenes: ?shot=arena|replay|league|compare
const shot = params.get('shot');
if (shot === 'arena') {
  state.tab = 'arena';
  state.arena = { ...state.arena, aId: params.get('a') ?? 'taktik', bId: params.get('b') ?? 'marge', seed: params.get('seed') ?? 'arena-8', step: Number(params.get('step') ?? 47) };
} else if (shot === 'replay') {
  state.tab = 'replay';
  state.replay.duel = runDuel(registry.get(params.get('a') ?? 'taktik-v1'), registry.get(params.get('b') ?? 'spiegel'), params.get('seed') ?? 'arena-11');
  state.replay.step = Number(params.get('step') ?? 34);
} else if (shot === 'league') {
  state.tab = 'league';
} else if (shot === 'compare') {
  state.tab = 'compare';
}
render();
