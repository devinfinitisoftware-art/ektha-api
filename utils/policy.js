// Refund: >=24h => 100%, <24h => 50%, no-show (past) => 0%
export function refundPercent(now, start) {
  const hours = (start - now) / (1000 * 60 * 60);
  if (hours >= 24) return 100;
  if (hours > 0) return 50;
  return 0;
}
