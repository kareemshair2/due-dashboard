import { sum } from "../utils/number-utils.js";

function groupBy(rows, keyFn) {
  const map = new Map();
  for (const row of rows) {
    const key = keyFn(row);
    if (!key) continue;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }
  return map;
}

export function summarizeCosts(rows) {
  const valid = rows.filter((row) => Number.isFinite(row.cost));
  const totalCost = sum(valid.map((row) => row.cost));
  const avgCost = valid.length ? totalCost / valid.length : null;

  const byDayMap = groupBy(rows, (row) => row.date || "غير محدد");
  const byDay = [...byDayMap.entries()]
    .map(([date, dayRows]) => ({
      date,
      records: dayRows.length,
      cost: sum(dayRows.map((r) => r.cost).filter(Number.isFinite)),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  /** @param {(row: any) => string} keyFn @param {"item" | "category" | "vehicle"} labelKey */
  function summarizeGroup(keyFn, labelKey) {
    const map = groupBy(rows, keyFn);
    return [...map.entries()]
      .map(([key, groupRows]) => {
        const groupCost = sum(groupRows.map((r) => r.cost).filter(Number.isFinite));
        return {
          item: null,
          category: null,
          vehicle: null,
          [labelKey]: key,
          records: groupRows.length,
          cost: groupCost,
          share: totalCost > 0 ? (groupCost / totalCost) * 100 : null,
        };
      })
      .sort((a, b) => b.cost - a.cost || String(a[labelKey]).localeCompare(String(b[labelKey]), "ar"));
  }

  const byItem = summarizeGroup((r) => r.item || "غير محدد", "item");
  const byCategory = summarizeGroup((r) => r.category || "غير محدد", "category");
  const byVehicle = summarizeGroup((r) => r.vehicle || "غير محدد", "vehicle");

  return {
    rows,
    records: rows.length,
    validRecords: valid.length,
    invalidRecords: rows.length - valid.length,
    totalCost,
    avgCost,
    itemCount: byItem.length,
    categoryCount: byCategory.length,
    vehicleCount: byVehicle.length,
    topItem: byItem[0] || null,
    topVehicle: byVehicle[0] || null,
    byDay,
    byItem,
    byCategory,
    byVehicle,
  };
}
