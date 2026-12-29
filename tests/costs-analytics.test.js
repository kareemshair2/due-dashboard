import { describe, expect, it } from "vitest";
import { summarizeCosts, filterCosts } from "../js/analytics/costs-analytics.js";

const rows = [
  { __row: 2, date: "2026-12-01", vehicle: "SUZUKI_GT06N", category: "ثابت", item: "ايجار", cost: 100 },
  { __row: 3, date: "2026-12-02", vehicle: "ف ب 4765_EV404", category: "ثابت", item: "ايجار", cost: 200 },
  { __row: 4, date: "2026-12-03", vehicle: "ط س 9285_EV404", category: "غير ثابت", item: "حنظل", cost: 300 },
  { __row: 5, date: "2026-12-04", vehicle: "ف ب 4765_EV404", category: "غير ثابت", item: "سريس", cost: 400 },
  { __row: 6, date: "2026-12-05", vehicle: "ط س 9285_EV404", category: "ثابت", item: "سيف تامر", cost: 500 },
  { __row: 7, date: "2026-12-06", vehicle: "ف ب 4765_EV404", category: "ثابت", item: "سيف تامر", cost: 600 },
  { __row: 8, date: "2026-12-07", vehicle: "SUZUKI_GT06N", category: "غير ثابت", item: "ضعابيل", cost: 700 },
];

describe("costs analytics", () => {
  it("sums total cost and computes average across valid records", () => {
    const s = summarizeCosts(rows, rows, {});
    expect(s.totalCost).toBe(2800);
    expect(s.records).toBe(7);
    expect(s.validRecords).toBe(7);
    expect(s.avgCost).toBe(400);
    expect(s.topItem.item).toBe("سيف تامر");
    expect(s.topVehicle.vehicle).toBe("ف ب 4765_EV404");
    expect(s.topVehicle.cost).toBe(1200);
  });

  it("groups by day, month, item, category and vehicle with shares", () => {
    const s = summarizeCosts(rows, rows, {});
    expect(s.byDay).toHaveLength(7);
    expect(s.byMonth).toHaveLength(1);
    expect(s.byMonth[0].cost).toBe(2800);
    expect(s.byCategory.find((c) => c.category === "ثابت").cost).toBe(1400);
    expect(s.byItem.find((i) => i.item === "ايجار").cost).toBe(300);
    expect(s.byCategory.reduce((acc, c) => acc + c.share, 0)).toBeCloseTo(100, 8);
  });

  it("filters by date range, vehicle, category, item, and search", () => {
    expect(filterCosts(rows, { from: "2026-12-01", to: "2026-12-02" })).toHaveLength(2);
    expect(filterCosts(rows, { vehicles: ["SUZUKI_GT06N"] })).toHaveLength(2);
    expect(filterCosts(rows, { categories: ["ثابت"] })).toHaveLength(4);
    expect(filterCosts(rows, { items: ["سيف تامر"] })).toHaveLength(2);
    expect(filterCosts(rows, { search: "حنظل" })).toHaveLength(1);
  });

  it("computes previous-period delta only when prior period has data", () => {
    const s = summarizeCosts(rows.slice(0, 3), rows, {
      from: "2026-12-01",
      to: "2026-12-03",
    });
    expect(s.previous).toEqual({ rows: 0, totalCost: 0 });
    expect(s.delta).toBeNull();

    const withPrev = summarizeCosts(rows.slice(3, 7), rows, {
      from: "2026-12-04",
      to: "2026-12-07",
    });
    expect(withPrev.previous.totalCost).toBe(600);
    expect(withPrev.delta.value).toBeCloseTo(((2200 - 600) / 600) * 100, 8);
  });

  it("handles missing and negative costs safely and emits insights", () => {
    const dirty = [
      { __row: 2, date: "2026-12-01", vehicle: "V1", category: "ثابت", item: "ايجار", cost: null },
      { __row: 3, date: "2026-12-02", vehicle: "V1", category: "ثابت", item: "ايجار", cost: -50 },
      { __row: 4, date: "2026-12-03", vehicle: "V2", category: "غير ثابت", item: "صيانة", cost: 100 },
    ];
    const s = summarizeCosts(dirty, dirty, {});
    expect(s.validRecords).toBe(2);
    expect(s.invalidRecords).toBe(1);
    expect(s.totalCost).toBe(50);
    expect(s.insights.some((i) => i.id === "cost-invalid-amount")).toBe(true);
  });

  it("returns safe empty state", () => {
    const s = summarizeCosts([], [], {});
    expect(s.totalCost).toBe(0);
    expect(s.avgCost).toBeNull();
    expect(s.insights).toEqual([]);
    expect(s.byDay).toEqual([]);
  });
});
