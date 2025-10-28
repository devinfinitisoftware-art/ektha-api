export function validateWeekly(weekly = []) {
  const byDay = new Map();
  for (const w of weekly) {
    if (w.startMin >= w.endMin) return { ok: false, reason: "start >= end" };
    if (w.startMin < 0 || w.endMin > 1440)
      return { ok: false, reason: "out_of_bounds" };
    const key = w.dow;
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key).push([w.startMin, w.endMin]);
  }
  for (const [, ranges] of byDay.entries()) {
    ranges.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < ranges.length; i++) {
      const prev = ranges[i - 1];
      const cur = ranges[i];
      if (cur[0] < prev[1]) return { ok: false, reason: "overlap" }; // overlap
    }
  }
  return { ok: true };
}
