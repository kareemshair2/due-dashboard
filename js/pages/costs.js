import { pageScaffold, mountPage } from "../components/page.js";
import { kpiCard, kpiGrid } from "../components/kpi.js";
import { chartCard, renderChart, CHART_COLORS } from "../components/chart.js";
import { tableCard, sortRows } from "../components/table.js";
import { dataNote } from "../components/states.js";
import { icon } from "../utils/icons.js";
import {
  formatCurrency,
  formatDate,
  formatDateRange,
  formatDecimal2,
  formatNumber,
  formatPercent,
} from "../utils/formatters.js";
import { downloadCSV } from "../utils/csv.js";
import { downloadExcel } from "../utils/excel.js";
import { distinctValues } from "../analytics/filters.js";
import { summarizeCosts } from "../analytics/costs-analytics.js";

export const meta = {
  title: "التكاليف",
  description: "تحليل تكاليف التشغيل حسب البند ونوع البند والعربة والتاريخ.",
};

/** @type {{ sort: { key: string, dir: string }, page: number, pageSize: number | "all" }} */
const ui = { sort: { key: "date", dir: "desc" }, page: 1, pageSize: 10 };
/** @type {{ sort: { key: string, dir: string }, page: number, pageSize: number | "all" }} */
const uiItem = { sort: { key: "cost", dir: "desc" }, page: 1, pageSize: 10 };
/** @type {{ sort: { key: string, dir: string }, page: number, pageSize: number | "all" }} */
const uiVehicle = { sort: { key: "cost", dir: "desc" }, page: 1, pageSize: 10 };

function optionsFor(state) {
  return {
    date: true,
    search: { placeholder: "ابحث بالبند أو العربة أو نوع البند" },
    vehicles: distinctValues(state.data.costs, (row) => row.vehicle).map((v) => ({ value: v, label: v })),
    categories: distinctValues(state.data.costs, (row) => row.category).map((v) => ({ value: v, label: v })),
    items: distinctValues(state.data.costs, (row) => row.item).map((v) => ({ value: v, label: v })),
  };
}

function filterCosts(rows, filters) {
  return rows.filter((row) => {
    if ((filters.from || filters.to) && (!row.date || (filters.from && row.date < filters.from) || (filters.to && row.date > filters.to))) {
      return false;
    }
    if (filters.vehicles?.length && !filters.vehicles.includes(row.vehicle)) return false;
    if (filters.categories?.length && !filters.categories.includes(row.category)) return false;
    if (filters.items?.length && !filters.items.includes(row.item)) return false;
    if (
      filters.search &&
      !(
        (row.item && row.item.includes(filters.search)) ||
        (row.vehicle && row.vehicle.includes(filters.search)) ||
        (row.category && row.category.includes(filters.search))
      )
    ) {
      return false;
    }
    return true;
  });
}

function compute(state, filters) {
  return summarizeCosts(filterCosts(state.data.costs, filters));
}

function sortedRows(summary) {
  return sortRows(summary.rows, ui.sort, [
    { key: "date", sortValue: (r) => r.date || "" },
    { key: "vehicle", sortValue: (r) => r.vehicle || "" },
    { key: "category", sortValue: (r) => r.category || "" },
    { key: "item", sortValue: (r) => r.item || "" },
    { key: "cost", sortValue: (r) => r.cost ?? -1 },
  ]);
}

function exportColumns() {
  return [
    { label: "التاريخ", value: (r) => r.date || "" },
    { label: "اسم العربية", value: (r) => r.vehicle || "" },
    { label: "نوع البند", value: (r) => r.category || "" },
    { label: "البند", value: (r) => r.item || "" },
    { label: "التكلفة", value: (r) => (Number.isFinite(r.cost) ? r.cost : "") },
  ];
}

function contentHtml(state, filters) {
  const summary = compute(state, filters);

  const cards = [
    kpiCard({
      label: "إجمالي التكاليف",
      value: formatCurrency(summary.totalCost),
      note: `${formatNumber(summary.records)} بند`,
      iconName: "CircleDollarSign",
      accent: true,
      tooltip: "مجموع عمود التكلفة لكل السجلات المفلترة",
    }),
    kpiCard({
      label: "عدد البنود",
      value: formatNumber(summary.records),
      unit: "سجل",
      note: `${formatNumber(summary.itemCount)} بند مختلف`,
      iconName: "FileText",
      tooltip: "عدد صفوف التكاليف المسجلة",
    }),
    kpiCard({
      label: "متوسط التكلفة",
      value: formatDecimal2(summary.avgCost),
      unit: "ج.م/بند",
      note: "التكلفة ÷ عدد البنود",
      iconName: "Gauge",
      tooltip: "إجمالي التكلفة ÷ عدد السجلات ذات التكلفة الصالحة",
    }),
    kpiCard({
      label: "العربات",
      value: formatNumber(summary.vehicleCount),
      unit: "عربة",
      note: summary.topVehicle ? `الأعلى: ${summary.topVehicle.vehicle}` : "لا توجد بيانات",
      iconName: "Truck",
      tooltip: "عدد العربات المسجلة في التكاليف",
    }),
    kpiCard({
      label: "أنواع البنود",
      value: formatNumber(summary.categoryCount),
      unit: "نوع",
      note: "مثل ثابت / متغير",
      iconName: "Layers",
      tooltip: "عدد التصنيفات المسجلة في عمود نوع البند",
    }),
    kpiCard({
      label: "أعلى بند تكلفة",
      value: summary.topItem ? formatCurrency(summary.topItem.cost) : "—",
      note: summary.topItem ? summary.topItem.item : "لا توجد بيانات",
      iconName: "TrendingUp",
      tooltip: "البند ذو أعلى إجمالي تكلفة في الفترة",
    }),
  ];

  const columns = [
    {
      key: "date",
      label: "التاريخ",
      render: (r) => `<span class="cell-main">${formatDate(r.date)}</span><span class="cell-sub">صف ${r.__row}</span>`,
    },
    { key: "vehicle", label: "اسم العربية", render: (r) => `<span class="cell-main">${r.vehicle || "—"}</span>` },
    { key: "category", label: "نوع البند", render: (r) => r.category || "—" },
    { key: "item", label: "البند", render: (r) => `<span class="cell-main">${r.item || "—"}</span>` },
    { key: "cost", label: "التكلفة", numeric: true, render: (r) => (Number.isFinite(r.cost) ? formatCurrency(r.cost) : "—") },
    {
      key: "share",
      label: "النسبة",
      numeric: true,
      sortable: false,
      render: (r) =>
        summary.totalCost > 0 && Number.isFinite(r.cost)
          ? formatPercent((r.cost / summary.totalCost) * 100)
          : "—",
    },
  ];

  return `
    ${dataNote({
      iconName: "Info",
      text: "التكاليف تُقرأ من أعمدة <strong>التاريخ، اسم العربية، نوع البند، البند، التكلفة</strong> فقط. الأعمدة الإضافية في التاب تُستخدم كقوائم اختيار ولا تدخل في الحسابات.",
    })}
    <div style="height:14px"></div>
    ${kpiGrid(cards)}

    <div class="section chart-grid">
      ${chartCard({
        id: "cost-item",
        title: "التكاليف حسب البند",
        subtitle: "ترتيب تنازلي حسب إجمالي التكلفة",
        empty: summary.byItem.length === 0,
      })}
      ${chartCard({
        id: "cost-vehicle",
        title: "التكاليف حسب العربة",
        subtitle: "إجمالي التكلفة لكل عربة",
        empty: summary.byVehicle.length === 0,
      })}
    </div>

    <div class="section chart-grid">
      ${chartCard({
        id: "cost-category",
        title: "توزيع أنواع البنود",
        subtitle: "حصة كل تصنيف من إجمالي التكاليف",
        empty: summary.byCategory.length === 0,
      })}
      ${chartCard({
        id: "cost-day",
        title: "اتجاه التكاليف اليومي",
        subtitle: "مجموع التكاليف يومياً",
        empty: summary.byDay.length === 0,
      })}
    </div>

    <div class="section">
      ${tableCard({
        columns,
        rows: sortedRows(summary),
        sort: ui.sort,
        page: ui.page,
        pageSize: ui.pageSize,
        title: "سجلات التكاليف",
        subtitle: formatDateRange(filters.from, filters.to),
        actions: `
          <button type="button" class="btn btn-secondary btn-sm" data-action="export-csv">${icon("Download", 14)} CSV</button>
          <button type="button" class="btn btn-secondary btn-sm" data-action="export-excel">${icon("FileSpreadsheet", 14)} Excel</button>
        `,
      })}
    </div>

    <div class="section">
      ${tableCard({
        columns: [
          { key: "item", label: "البند", sticky: true, render: (r) => `<strong>${r.item}</strong>` },
          { key: "records", label: "السجلات", numeric: true, render: (r) => formatNumber(r.records) },
          { key: "cost", label: "إجمالي التكلفة", numeric: true, render: (r) => formatCurrency(r.cost) },
          { key: "share", label: "النسبة", numeric: true, render: (r) => formatPercent(r.share) },
        ],
        rows: summary.byItem,
        sort: uiItem.sort,
        page: uiItem.page,
        pageSize: uiItem.pageSize,
        title: "ملخص التكاليف حسب البند",
        subtitle: `${summary.byItem.length} بند`,
        actions: `<span data-stats="item" hidden></span>`,
      })}
    </div>

    <div class="section">
      ${tableCard({
        columns: [
          { key: "vehicle", label: "العربة", sticky: true, render: (r) => `<strong>${r.vehicle}</strong>` },
          { key: "records", label: "السجلات", numeric: true, render: (r) => formatNumber(r.records) },
          { key: "cost", label: "إجمالي التكلفة", numeric: true, render: (r) => formatCurrency(r.cost) },
          { key: "share", label: "النسبة", numeric: true, render: (r) => formatPercent(r.share) },
        ],
        rows: summary.byVehicle,
        sort: uiVehicle.sort,
        page: uiVehicle.page,
        pageSize: uiVehicle.pageSize,
        title: "ملخص التكاليف حسب العربة",
        subtitle: `${summary.byVehicle.length} عربة`,
        actions: `<span data-stats="vehicle" hidden></span>`,
      })}
    </div>
  `;
}

function bindContent(contentHost, summary, refresh) {
  contentHost.querySelectorAll("[data-sort-key]").forEach((button) => {
    button.addEventListener("click", () => {
      const table = button.closest(".table-card");
      const isItem = table?.querySelector('[data-stats="item"]');
      const isVehicle = table?.querySelector('[data-stats="vehicle"]');
      const sortState = isItem ? uiItem.sort : isVehicle ? uiVehicle.sort : ui.sort;
      const key = button.dataset.sortKey;
      if (sortState.key === key) sortState.dir = sortState.dir === "asc" ? "desc" : "asc";
      else { sortState.key = key; sortState.dir = "asc"; }
      refresh();
    });
  });

  contentHost.querySelectorAll("[data-page]").forEach((button) => {
    button.addEventListener("click", () => {
      const table = button.closest(".table-card");
      const isItem = table?.querySelector('[data-stats="item"]');
      const isVehicle = table?.querySelector('[data-stats="vehicle"]');
      const page = Number(button.dataset.page) || 1;
      if (isItem) uiItem.page = page;
      else if (isVehicle) uiVehicle.page = page;
      else ui.page = page;
      refresh();
    });
  });

  contentHost.querySelectorAll("[data-page-size]").forEach((select) => {
    select.addEventListener("change", (event) => {
      const table = select.closest(".table-card");
      const isItem = table?.querySelector('[data-stats="item"]');
      const isVehicle = table?.querySelector('[data-stats="vehicle"]');
      const value = event.target.value === "all" ? "all" : Number(event.target.value);
      if (isItem) { uiItem.pageSize = value; uiItem.page = 1; }
      else if (isVehicle) { uiVehicle.pageSize = value; uiVehicle.page = 1; }
      else { ui.pageSize = value; ui.page = 1; }
      refresh();
    });
  });

  contentHost.querySelector('[data-action="export-csv"]')?.addEventListener("click", () => {
    downloadCSV(`due-costs-${Date.now()}`, sortedRows(summary), exportColumns());
  });
  contentHost.querySelector('[data-action="export-excel"]')?.addEventListener("click", () => {
    downloadExcel(`due-costs-${Date.now()}`, sortedRows(summary), exportColumns());
  });
}

function mount(root, state) {
  mountPage(root, {
    state,
    page: "costs",
    options: optionsFor(state),
    renderContent: (filters) => contentHtml(state, filters),
    mountContent: (contentHost, filters, refresh) => {
      const summary = compute(state, filters);
      bindContent(contentHost, summary, refresh);

      if (summary.byItem.length) {
        const items = summary.byItem.slice(0, 10);
        renderChart("cost-item", {
          type: "bar",
          data: {
            labels: items.map((i) => i.item),
            datasets: [{
              label: "التكلفة (ج.م)",
              data: items.map((i) => i.cost),
              backgroundColor: items.map((_, idx) => idx === 0 ? CHART_COLORS[0] : "rgba(164, 14, 14, 0.32)"),
              borderRadius: 5,
              borderSkipped: false,
              barThickness: 18,
            }],
          },
          options: {
            indexAxis: "y",
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { x: { beginAtZero: true }, y: { reverse: true, grid: { display: false } } },
          },
        });
      }

      if (summary.byVehicle.length) {
        const vehicles = summary.byVehicle.slice(0, 10);
        renderChart("cost-vehicle", {
          type: "bar",
          data: {
            labels: vehicles.map((i) => i.vehicle),
            datasets: [{
              label: "التكلفة (ج.م)",
              data: vehicles.map((i) => i.cost),
              backgroundColor: vehicles.map((_, idx) => CHART_COLORS[idx % CHART_COLORS.length]),
              borderRadius: 5,
              borderSkipped: false,
              barThickness: 18,
            }],
          },
          options: {
            indexAxis: "y",
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { x: { beginAtZero: true }, y: { reverse: true, grid: { display: false } } },
          },
        });
      }

      if (summary.byCategory.length) {
        renderChart("cost-category", {
          type: "doughnut",
          data: {
            labels: summary.byCategory.map((i) => i.category),
            datasets: [{
              data: summary.byCategory.map((i) => i.cost),
              backgroundColor: summary.byCategory.map((_, idx) => CHART_COLORS[idx % CHART_COLORS.length]),
              borderColor: "transparent",
              borderWidth: 2,
            }],
          },
          options: { responsive: true, maintainAspectRatio: false, cutout: "62%", plugins: { legend: { position: "bottom" } } },
        });
      }

      if (summary.byDay.length) {
        renderChart("cost-day", {
          type: "line",
          data: {
            labels: summary.byDay.map((d) => formatDate(d.date)),
            datasets: [{
              label: "التكلفة (ج.م)",
              data: summary.byDay.map((d) => d.cost),
              borderColor: CHART_COLORS[0],
              backgroundColor: "rgba(164, 14, 14, 0.12)",
              fill: true,
              tension: 0.35,
              borderWidth: 2,
              pointRadius: 3,
            }],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { x: { grid: { display: false } }, y: { beginAtZero: true } },
          },
        });
      }
    },
  });
}

export function render(state) {
  return pageScaffold({
    meta,
    filters: state.filters.costs,
    options: optionsFor(state),
    page: "costs",
    actions: `<button type="button" class="btn btn-secondary" data-action="print">${icon("Printer", 16)} طباعة التقرير</button>`,
  });
}

export { mount };
