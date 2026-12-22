// Version comparison: X vs Y against the same opponents on the same seeds,
// plus the list of orders whose outcome changed between the two versions.
import { runDuel } from './duel-engine.js';

export const COMPARE_SEEDS = ['compare-1', 'compare-2', 'compare-3', 'compare-4'];

// Orders where winner category or profit differed between the X-run and
// the Y-run of the same seed/opponent (aligned by playing + order index).
export function changedOrdersBetweenRuns(xDuel, yDuel, versionXId, versionYId) {
  const category = (entry, versionId) =>
    entry.winnerBotId === null ? 'nobody' : entry.winnerBotId === versionId ? 'version' : 'opponent';
  const versionBid = (entry, versionId) =>
    entry.seat1BotId === versionId ? entry.seat1Bid : entry.seat2Bid;
  const changed = [];
  for (let i = 0; i < xDuel.entries.length; i++) {
    const x = xDuel.entries[i], y = yDuel.entries[i];
    const xCat = category(x, versionXId), yCat = category(y, versionYId);
    const xProfit = xCat === 'version' ? x.profit : 0;
    const yProfit = yCat === 'version' ? y.profit : 0;
    if (xCat !== yCat || xProfit !== yProfit) {
      changed.push({
        seed: xDuel.seed, playing: x.playing, orderIndex: x.orderIndex,
        size: x.size, ceiling: x.ceiling,
        xBid: versionBid(x, versionXId), xOutcome: xCat, xProfit,
        yBid: versionBid(y, versionYId), yOutcome: yCat, yProfit,
      });
    }
  }
  return changed;
}

export function compareBotVersions(botX, botY, opponents, seeds = COMPARE_SEEDS) {
  const perOpponent = [];
  const allChanged = [];
  let totalX = 0, totalY = 0, winsX = 0, winsY = 0, drawsX = 0, drawsY = 0, duelsEach = 0;
  for (const opponent of opponents) {
    let scoreX = 0, scoreY = 0, wX = 0, dX = 0, lX = 0, wY = 0, dY = 0, lY = 0;
    for (const seed of seeds) {
      const xDuel = runDuel(botX, opponent, seed);
      const yDuel = runDuel(botY, opponent, seed);
      duelsEach++;
      scoreX += xDuel.totalA; scoreY += yDuel.totalA;
      if (xDuel.winnerBotId === botX.id) wX++; else if (xDuel.winnerBotId === null) dX++; else lX++;
      if (yDuel.winnerBotId === botY.id) wY++; else if (yDuel.winnerBotId === null) dY++; else lY++;
      allChanged.push(...changedOrdersBetweenRuns(xDuel, yDuel, botX.id, botY.id)
        .map((c) => ({ ...c, opponentName: opponent.name })));
    }
    perOpponent.push({
      opponentId: opponent.id, opponentName: opponent.name,
      scoreX, scoreY, delta: scoreY - scoreX,
      recordX: `${wX}W ${dX}D ${lX}L`, recordY: `${wY}W ${dY}D ${lY}L`,
    });
    totalX += scoreX; totalY += scoreY;
    winsX += wX; winsY += wY; drawsX += dX; drawsY += dY;
  }
  return {
    botX, botY, opponents, seeds, perOpponent,
    totalX, totalY, delta: totalY - totalX, duelsEach,
    winsX, winsY, drawsX, drawsY,
    changedOrders: allChanged,
    verdict: totalY === totalX
      ? `${botY.name} = ${botX.name} (${totalX} pts each over ${duelsEach} duels)`
      : `${totalY > totalX ? botY.name : botX.name} ${totalY > totalX ? '+' : ''}${totalY - totalX} over ${duelsEach} duels`,
  };
}
