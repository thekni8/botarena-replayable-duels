// Leaderboard: round-robin league, every pair in both seat orders.
import { runDuel } from './duel-engine.js';

export const LEAGUE_SEEDS = ['league-1', 'league-2', 'league-3', 'league-4', 'league-5', 'league-6', 'league-7', 'league-8'];

// Each pair meets on every seed twice: A-first and B-first seat order
// (a duel itself already swaps seats between its two playings).
export function runRoundRobin(bots, seeds = LEAGUE_SEEDS) {
  const rows = new Map(bots.map((b) => [b.id, {
    botId: b.id, name: b.name, played: 0, wins: 0, draws: 0, losses: 0,
    leaguePoints: 0, totalScore: 0, ordersWon: 0,
  }]));
  const matrix = new Map(); // "a|b" -> {wins, draws, losses} from a's view
  const cell = (a, b) => {
    const key = a + '|' + b;
    if (!matrix.has(key)) matrix.set(key, { wins: 0, draws: 0, losses: 0 });
    return matrix.get(key);
  };
  let duelsPlayed = 0;
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const seed of seeds) {
        for (const [first, second] of [[bots[i], bots[j]], [bots[j], bots[i]]]) {
          const duel = runDuel(first, second, seed);
          duelsPlayed++;
          const rowFirst = rows.get(first.id), rowSecond = rows.get(second.id);
          rowFirst.played++; rowSecond.played++;
          rowFirst.totalScore += duel.totalA;
          rowSecond.totalScore += duel.totalB;
          rowFirst.ordersWon += duel.entries.filter((e) => e.winnerBotId === first.id).length;
          rowSecond.ordersWon += duel.entries.filter((e) => e.winnerBotId === second.id).length;
          if (duel.winnerBotId === null) {
            rowFirst.draws++; rowSecond.draws++;
            rowFirst.leaguePoints += 1; rowSecond.leaguePoints += 1;
            cell(first.id, second.id).draws++; cell(second.id, first.id).draws++;
          } else if (duel.winnerBotId === first.id) {
            rowFirst.wins++; rowSecond.losses++; rowFirst.leaguePoints += 3;
            cell(first.id, second.id).wins++; cell(second.id, first.id).losses++;
          } else {
            rowSecond.wins++; rowFirst.losses++; rowSecond.leaguePoints += 3;
            cell(second.id, first.id).wins++; cell(first.id, second.id).losses++;
          }
        }
      }
    }
  }
  return { rows: [...rows.values()], matrix, duelsPlayed, seeds };
}

// Sorted league table: league points (3/1/0), then average duel score.
export function leagueTable(roundRobin) {
  return roundRobin.rows
    .map((r) => ({ ...r, avgScore: r.played ? r.totalScore / r.played : 0 }))
    .sort((a, b) => b.leaguePoints - a.leaguePoints || b.avgScore - a.avgScore || a.name.localeCompare(b.name));
}
