import { playerGrade, sortPlayers } from './catalog-order.mjs';

/**
 * Mixed Big Time/Epic artwork uses the second (raised) slot for Big Time.
 * Other previews use up to three cards of the highest verified grade.
 * @template {{ id: string, playerType?: number, overallRating?: number | null }} T
 * @param {{ players?: T[] }} pack
 * @returns {T[]}
 */
export function selectPackPreview(pack) {
  const players = sortPlayers(Array.isArray(pack?.players) ? pack.players : []);
  if (!players.length) return [];
  const featured = players[0];
  if (featured.playerType === 7) {
    const [left, right] = players.filter(player => player.playerType === 5);
    if (left) return right ? [left, featured, right] : [left, featured];
  }
  const featuredRank = playerGrade(featured).rank;
  return players.filter(player => playerGrade(player).rank === featuredRank).slice(0, 3);
}
