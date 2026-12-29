import { sum, average } from "../utils/number-utils.js";
import { previousRange } from "../utils/date-utils.js";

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

export function filterCosts(rows, filters) {
  return rows.filter((row) => {
    if ((filters.from || filters.to) && !inRange(row.date, filters.from, filters.to)) return false;
    if (filters.vehicles?.length && !filters.vehicles.includes(row.vehicle)) return false;
    if (filters.categories?.length && !filters.categories.includes(row.category)) return false;
    if (filters.items?.length && !filters.items.includes(row.item)) return false;
    if (filters.search) {
      const needle = String(filters.search).trim().toLowerCase();
      const haystack = [row.item, row.category, row.vehicle, row.dateRaw]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (needle && !haystack.includes(needle)) return false;
    }
    return true;
  });
}

function inRange(iso, from, to) {
  if (!from && !to) return true;
  if (!iso) return false;
  if (from && iso < from) return false;
  if (to && iso > to) return false;
  return true;
}

function groupSummary(rows, keyFn, labelKey, totalCost) {
  const map = groupBy(rows, keyFn);
  return [...map.entries()]
    .map(([key, groupRows]) => {
      const cost = sum(groupRows.map((r) => r.cost).filter(Number.isFinite));
      return {
        item: null,
        category: null,
        vehicle: null,
        [labelKey]: key,
        records: groupRows.length,
        cost,
        share: totalCost > 0 ? (cost / totalCost) * 100 : null,
      };
    })
    .sort((a, b) => b.cost - a.cost || String(a[labelKey]).localeCompare(String(b[labelKey]), "ar"));
}

export function summarizeCosts(rows, allRows = rows, filters = {}) {
  const valid = rows.filter((r) => Number.isFinite(r.cost));
  const invalid = rows.filter((r) => !Number.isFinite(r.cost));
  const totalCost = sum(valid.map((r) => r.cost));
  const avgCost = valid.length ? average(valid.map((r) => r.cost)) : null;

  const byDayMap = groupBy(rows, (r) => r.date || "غير محدد");
  const byDay = [...byDayMap.entries()]
    .map(([date, dayRows]) => ({
      date,
      records: dayRows.length,
      cost: sum(dayRows.map((r) => r.cost).filter(Number.isFinite)),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const byMonthMap = new Map();
  for (const row of rows) {
    if (!row.date || row.date === "غير محدد") continue;
    const month = row.date.slice(0, 7);
    if (!byMonthMap.has(month)) byMonthMap.set(month, []);
    byMonthMap.get(month).push(row);
  }
  const byMonth = [...byMonthMap.entries()]
    .map(([month, monthRows]) => ({
      month,
      records: monthRows.length,
      cost: sum(monthRows.map((r) => r.cost).filter(Number.isFinite)),
    }))
    .sort((a, b) => a.month.localeCompare(b.month));

  const byItem = groupSummary(rows, (r) => r.item || "غير محدد", "item", totalCost);
  const byCategory = groupSummary(rows, (r) => r.category || "غير محدد", "category", totalCost);
  const byVehicle = groupSummary(rows, (r) => r.vehicle || "غير محدد", "vehicle", totalCost);

  // Compare with the immediately preceding period of equal length when a date range is active
  let previous = null;
  let delta = null;
  if (filters.from && filters.to) {
    const prev = previousRange(filters.from, filters.to);
    const prevRows = filterCosts(allRows, { ...filters, from: prev.from, to: prev.to });
    const prevCost = sum(prevRows.map((r) => r.cost).filter(Number.isFinite));
    previous = { rows: prevRows.length, totalCost: prevCost };
    if (prevCost > 0) {
      delta = {
        value: ((totalCost - prevCost) / prevCost) * 100,
        absolute: totalCost - prevCost,
        tone: totalCost > prevCost ? "bad" : totalCost < prevCost ? "good" : "neutral",
        previousCost: prevCost,
      };
    }
  }

  // Rule-based insights (transparent, no AI, no assumptions presented as facts)
  const insights = [];
  if (invalid.length > 0) {
    insights.push({
      id: "cost-invalid-amount",
      severity: "warning",
      icon: "AlertTriangle",
      title: "سجلات بتكلفة غير صالحة",
      text: `يوجد <strong>${invalid.length}</strong> سجل بدون قيمة تكلفة رقمية ضمن النتائج الحالية.`,
      metric: `${invalid.length} سجل`,
      action: "مراجعة السجلات في تاب COSTS وإكمال عمود التكلفة.",
      detailFilter: { key: "invalid", label: "تكلفة غير صالحة" },
    });
  }
  if (byVehicle.length > 1 && byVehicle[0].cost > 0) {
    const top = byVehicle[0];
    insights.push({
      id: "cost-top-vehicle",
      severity: "info",
      icon: "Truck",
      title: "أعلى عربة من حيث التكلفة",
      text: `<strong>${top.vehicle}</strong> تمثل <strong>${formatShare(top.share)}</strong> من إجمالي التكاليف في الفترة المحددة.`,
      metric: `${Math.round(top.cost).toLocaleString("en-EG")} ج.م`,
      detailFilter: { key: "vehicles", value: top.vehicle },
    });
  }
  if (byItem.length > 1 && byItem[0].cost > 0) {
    const top = byItem[0];
    insights.push({
      id: "cost-top-item",
      severity: "info",
      icon: "FileText",
      title: "أعلى بند إنفاق",
      text: `بند <strong>${top.item}</strong> هو الأعلى تكلفة بنسبة <strong>${formatShare(top.share)}</strong> من الإجمالي.`,
      metric: `${Math.round(top.cost).toLocaleString("en-EG")} ج.م`,
      detailFilter: { key: "items", value: top.item },
    });
  }
  if (delta && Math.abs(delta.value) >= 20) {
    insights.push({
      id: "cost-period-change",
      severity: delta.value > 0 ? "warning" : "success",
      icon: delta.value > 0 ? "TrendingUp" : "TrendingDown",
      title: delta.value > 0 ? "ارتفاع التكاليف عن الفترة السابقة" : "انخفاض التكاليف عن الفترة السابقة",
      text: `إجمالي التكاليف ${delta.value > 0 ? "زاد" : "انخفض"} بمقدار <strong>${Math.round(Math.abs(delta.absolute)).toLocaleString("en-EG")} ج.م</strong> مقارنة بالفترة السابقة المساوية في المدة.`,
      metric: `${delta.value > 0 ? "+" : ""}${delta.value.toFixed(1)}%`,
    });
  }
  if (byCategory.length > 1 && byCategory[0].share !== null && byCategory[0].share >= 70) {
    insights.push({
      id: "cost-category-concentration",
      severity: "info",
      icon: "Layers",
      title: "تركز الإنفاق في تصنيف واحد",
      text: `تصنيف <strong>${byCategory[0].category}</strong> يمثل <strong>${formatShare(byCategory[0].share)}</strong> من إجمالي التكاليف.`,
      metric: formatShare(byCategory[0].share),
      detailFilter: { key: "categories", value: byCategory[0].category },
    });
  }

  return {
    rows,
    allRows,
    records: rows.length,
    validRecords: valid.length,
    invalidRecords: invalid.length,
    totalCost,
    avgCost,
    itemCount: byItem.length,
    categoryCount: byCategory.length,
    vehicleCount: byVehicle.length,
    topItem: byItem[0] || null,
    topVehicle: byVehicle[0] || null,
    byDay,
    byMonth,
    byItem,
    byCategory,
    byVehicle,
    previous,
    delta,
    insights,
  };
}

function formatShare(value) {
  return Number.isFinite(value) ? `${value.toFixed(1)}%` : "—";
}
