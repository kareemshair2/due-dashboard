import { sum } from "../utils/number-utils.js";

export function summarizeBranches(rows, exceptionalRows = []) {
  const totalPickup = sum(
    rows.map((row) => row.pickup).filter((value) => Number.isFinite(value)),
  );

  const distinctDays = new Set(rows.map((row) => row.date).filter(Boolean)).size;
  const averageDailyPickup = distinctDays ? totalPickup / distinctDays : null;

  // Aggregate records by branch name so each branch appears once.
  const map = new Map();
  for (const row of rows) {
    const branch = row.branch && row.branch.trim() ? row.branch.trim() : "غير محدد";
    if (!map.has(branch)) {
      map.set(branch, { branch, pickup: 0, records: 0, rows: [] });
    }
    const item = map.get(branch);
    item.records += 1;
    item.pickup += Number.isFinite(row.pickup) ? row.pickup : 0;
    item.rows.push(row);
  }

  const list = [...map.values()]
    .map((item) => ({
      ...item,
      share: totalPickup > 0 ? (item.pickup / totalPickup) * 100 : null,
    }))
    .sort((a, b) => b.pickup - a.pickup || a.branch.localeCompare(b.branch, "ar"));

  const active = list.filter((item) => item.pickup > 0);
  const zero = list.filter((item) => item.pickup <= 0);
  const exceptionalTotal = sum(
    exceptionalRows.map((row) => row.pickup).filter((value) => Number.isFinite(value)),
  );

  return {
    rows,
    list,
    count: list.length,
    totalPickup,
    distinctDays,
    averageDailyPickup,
    activeCount: active.length,
    zeroCount: zero.length,
    averageActive: active.length ? totalPickup / active.length : null,
    top: list[0] || null,
    zero,
    exceptionalRows,
    exceptionalTotal,
  };
}

export function branchShare(summary, branchName) {
  const item = summary.list.find((entry) => entry.branch === branchName);
  return item?.share ?? null;
}
