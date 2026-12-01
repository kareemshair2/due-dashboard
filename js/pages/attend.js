import { pageScaffold, mountPage } from "../components/page.js";
import { kpiCard, kpiGrid } from "../components/kpi.js";
import { chartCard, renderChart, CHART_COLORS } from "../components/chart.js";
import { tableCard, sortRows } from "../components/table.js";
import { icon } from "../utils/icons.js";
import {
  formatCurrency,
  formatDate,
  formatDateRange,
  formatDecimal,
  formatNumber,
  formatPercent,
} from "../utils/formatters.js";
import { downloadCSV } from "../utils/csv.js";
import { downloadExcel } from "../utils/excel.js";
import {
  distinctValues,
  filterBranches,
  filterCars,
  filterExceptionalBranches,
  filterOrders,
} from "../analytics/filters.js";
import { summarizeAttend } from "../analytics/attend-analytics.js";
import { buildInsights } from "../analytics/insights.js";

export const meta = {
  title: "حضور وانصراف السائقين",
  description:
    "تحليل الحضور والانصراف حسب السائقين والوردية والتاريخ، مع حساب معدل الحضور ومؤشرات الأداء.",
};

/** @type {{ sort: { key: string, dir: string }, page: number, pageSize: number | "all" }} */
const ui = { sort: { key: "date", dir: "desc" }, page: 1, pageSize: 10 };

function optionsFor(state) {
  return {
    date: true,
    search: { placeholder: "ابحث باسم السائق أو الوردية" },
    drivers: distinctValues(state.data.attend, (row) => row.driver).map((value) => ({
      value,
      label: value,
    })),
    shifts: distinctValues(state.data.attend, (row) => row.shift).map((value) => ({
      value,
      label: value,
    })),
  };
}

function compute(state, filters) {
  return summarizeAttend(filterAttend(state.data.attend, filters));
}

function filterAttend(rows, filters) {
  return rows.filter((row) => {
    if (!filters.from && !filters.to) {
      // no date filter
    } else if (!inDateRange(row.date, filters.from, filters.to)) {
      return false;
    }
    if (filters.drivers && filters.drivers.length && !filters.drivers.includes(row.driver)) {
      return false;
    }
    if (filters.shifts && filters.shifts.length && !filters.shifts.includes(row.shift)) {
      return false;
    }
    if (
      filters.search &&
      !(
        (row.driver && row.driver.includes(filters.search)) ||
        (row.shift && row.shift.includes(filters.search))
      )
    ) {
      return false;
    }
    return true;
  });
}

function inDateRange(iso, from, to) {
  if (!from && !to) return true;
  if (!iso) return false;
  if (from && iso < from) return false;
  if (to && iso > to) return false;
  return true;
}

function insightList(insights) {
  if (!insights.length) return `<div class="table-empty">لا توجد مؤشرات كافية.</div>`;
  return `
    <div class="insight-list">
      ${insights
        .map(
          (item) => `
            <div class="insight-item is-${item.severity}">
              <span class="insight-icon">${icon(item.icon, 15)}</span>
              <div class="insight-copy">
                <div class="insight-title">${item.title}</div>
                <div class="insight-text">${item.text}</div>
              </div>
            </div>
          `,
        )
        .join("")}
    </div>
  `;
}

function contentHtml(state, filters) {
  const summary = compute(state, filters);
  const insights = buildInsights({
    attend: summary,
    validation: state.validation,
    meta: state.meta,
  }).slice(0, 6);

  const cards = [
    kpiCard({
      label: "إجمالي السجلات",
      value: formatNumber(summary.totalRecords),
      unit: "سجل",
      note: `${formatNumber(summary.uniqueDrivers)} سائق فريد`,
      iconName: "FileText",
      accent: true,
      tooltip: "عدد صفوف الحضور المسجلة في الفترة المختارة",
    }),
    kpiCard({
      label: "السائقون الفريدون",
      value: formatNumber(summary.uniqueDrivers),
      unit: "سائق",
      note: "كل سائق يُحتسب مرة واحدة",
      iconName: "Users",
      tooltip: "عدد السائقين المميزين في السجلات",
    }),
    kpiCard({
      label: "السجلات الصالحة",
      value: formatNumber(summary.validRecords),
      unit: "سجل",
      note: `معدل الحضور ${formatPercent(summary.attendanceRate)}`,
      iconName: "CheckCircle2",
      delta:
        summary.attendanceRate !== null
          ? { value: summary.attendanceRate, tone: "good" }
          : null,
      tooltip: "السجلات التي بها عدد رحلات أكبر من صفر",
    }),
    kpiCard({
      label: "السجلات الناقصة",
      value: formatNumber(summary.invalidRecords),
      unit: "سجل",
      note: summary.invalidRecords ? "بدون رحلات مسجلة" : "جميع السجلات صالحة",
      iconName: "AlertTriangle",
      tooltip: "السجلات التي لا تحتوي على عدد رحلات صالح",
    }),
    kpiCard({
      label: "إجمالي الرحلات",
      value: formatNumber(summary.totalTrips),
      unit: "رحلة",
      note: "مجموع عدد الرحلات المسجلة",
      iconName: "TripOrigin",
      tooltip: "مجموع عمود عدد الرحلات للسجلات الصالحة",
    }),
    kpiCard({
      label: "معدل الحضور",
      value: formatPercent(summary.attendanceRate),
      unit: "%",
      note: "السجلات الصالحة ÷ إجمالي السجلات",
      iconName: "TrendingUp",
      tooltip: "نسبة السجلات التي تحتوي على رحلات إلى إجمالي السجلات",
    }),
    kpiCard({
      label: "السائقون النشطون",
      value: formatNumber(summary.activeDriverCount),
      unit: "سائق",
      note: "لديه رحلة واحدة على الأقل",
      iconName: "UserCheck",
      tooltip: "عدد السائقين الذين لديهم سجل واحد على الأقل برحلات صالحة",
    }),
  ];

  const rows = sortAttendRows(summary);
  const columns = [
    {
      key: "date",
      label: "التاريخ",
      sortable: true,
      render: (row) => `<span class="cell-main">${formatDate(row.date)}</span><span class="cell-sub">صف ${row.__row}</span>`,
    },
    {
      key: "driver",
      label: "السائق",
      sortable: true,
      render: (row) => `<span class="cell-main">${row.driver || "—"}</span>`,
    },
    {
      key: "shift",
      label: "الوردية",
      sortable: true,
      render: (row) => `<span class="cell-main">${row.shift || "—"}</span>`,
    },
    {
      key: "trips",
      label: "عدد الرحلات",
      numeric: true,
      sortable: true,
      render: (row) => (Number.isFinite(row.trips) ? formatNumber(row.trips) : "—"),
    },
    {
      key: "status",
      label: "الحالة",
      sortable: false,
      render: (row) =>
        row.isValid
          ? `<span class="badge badge-success">حاضر</span>`
          : `<span class="badge badge-neutral">بدون رحلات</span>`,
    },
  ];

  return `
    ${kpiGrid(cards)}

    <div class="section chart-grid">
      ${chartCard({
        id: "att-day",
        title: "اتجاه الحضور اليومي",
        subtitle: "عدد السجلات الصالحة يومياً",
        span: true,
        empty: summary.byDay.length === 0,
      })}
      ${chartCard({
        id: "att-driver",
        title: "الرحلات حسب السائق",
        subtitle: "إجمالي الرحلات لكل سائق",
        empty: summary.byDriver.length === 0,
      })}
    </div>

    <div class="section chart-grid">
      ${chartCard({
        id: "att-shift",
        title: "التوزيع حسب الوردية",
        subtitle: "عدد السجلات في كل وردية",
        empty: summary.byShift.length === 0,
      })}
      <section class="card">
        <div class="card-head">
          <div class="card-head-copy">
            <span class="card-title">مؤشرات الحضور</span>
            <span class="card-subtitle">قراءات محسوبة من السجلات المفلترة</span>
          </div>
        </div>
        <div class="card-body">${insightList(insights)}</div>
      </section>
    </div>

    <div class="section">
      ${tableCard({
        columns,
        rows,
        sort: ui.sort,
        page: ui.page,
        pageSize: ui.pageSize,
        title: "سجلات الحضور والانصراف",
        subtitle: "سجلات السائقين بالتواريخ والورديات",
        actions: `
          <button type="button" class="btn btn-secondary btn-sm" data-action="export-csv">${icon("Download", 14)} CSV</button>
          <button type="button" class="btn btn-secondary btn-sm" data-action="export-excel">${icon("FileSpreadsheet", 14)} Excel</button>
        `,
      })}
    </div>
  `;
}

function sortAttendRows(summary) {
  const columns = [
    { key: "date", sortValue: (row) => row.date || "" },
    { key: "driver", sortValue: (row) => row.driver || "" },
    { key: "shift", sortValue: (row) => row.shift || "" },
    { key: "trips", sortValue: (row) => row.trips ?? -1 },
  ];
  return sortRows(summary.rows, ui.sort, columns);
}

function bindContent(contentHost, summary, refresh) {
  contentHost.querySelectorAll("[data-sort-key]").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.dataset.sortKey;
      if (ui.sort.key === key) ui.sort.dir = ui.sort.dir === "asc" ? "desc" : "asc";
      else ui.sort = { key, dir: "asc" };
      refresh();
    });
  });

  contentHost.querySelectorAll("[data-page]").forEach((button) => {
    button.addEventListener("click", () => {
      ui.page = Number(button.dataset.page) || 1;
      refresh();
    });
  });

  contentHost.querySelector("[data-page-size]")?.addEventListener("change", (event) => {
    ui.pageSize = event.target.value === "all" ? "all" : Number(event.target.value);
    ui.page = 1;
    refresh();
  });

  const rows = () => sortAttendRows(summary);
  contentHost.querySelector('[data-action="export-csv"]')?.addEventListener("click", () => {
    downloadCSV(`due-attend-${Date.now()}`, rows(), exportColumns());
  });
  contentHost.querySelector('[data-action="export-excel"]')?.addEventListener("click", () => {
    downloadExcel(`due-attend-${Date.now()}`, rows(), exportColumns());
  });
}

function exportColumns() {
  return [
    { label: "التاريخ", value: (row) => row.date || "" },
    { label: "السائق", value: (row) => row.driver || "" },
    { label: "الوردية", value: (row) => row.shift || "" },
    { label: "عدد الرحلات", value: (row) => (Number.isFinite(row.trips) ? row.trips : "") },
    {
      label: "الحالة",
      value: (row) => (row.isValid ? "حاضر" : "بدون رحلات"),
    },
  ];
}

function mount(root, state) {
  const options = optionsFor(state);
  mountPage(root, {
    state,
    page: "attend",
    options,
    renderContent: (filters) => contentHtml(state, filters),
    mountContent: (contentHost, filters, refresh) => {
      const summary = compute(state, filters);
      bindContent(contentHost, summary, refresh);

      if (summary.byDay.length) {
        renderChart("att-day", {
          type: "line",
          data: {
            labels: summary.byDay.map((day) => formatDate(day.date)),
            datasets: [
              {
                label: "السجلات الصالحة",
                data: summary.byDay.map((day) => day.validRecords),
                borderColor: CHART_COLORS[0],
                backgroundColor: "rgba(164, 14, 14, 0.12)",
                fill: true,
                tension: 0.35,
                borderWidth: 2,
                pointRadius: 3,
              },
              {
                label: "إجمالي السجلات",
                data: summary.byDay.map((day) => day.records),
                borderColor: CHART_COLORS[1],
                backgroundColor: "transparent",
                borderWidth: 2,
                tension: 0.35,
                pointRadius: 3,
                borderDash: [4, 4],
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: "index", intersect: false },
            plugins: { legend: { position: "bottom" } },
            scales: {
              x: { grid: { display: false } },
              y: { beginAtZero: true },
            },
          },
        });
      }

      if (summary.byDriver.length) {
        renderChart("att-driver", {
          type: "bar",
          data: {
            labels: summary.byDriver.map((item) => item.driver),
            datasets: [
              {
                label: "الرحلات",
                data: summary.byDriver.map((item) => item.trips),
                backgroundColor: summary.byDriver.map((_, index) =>
                  CHART_COLORS[index % CHART_COLORS.length],
                ),
                borderRadius: 5,
                borderSkipped: false,
                barThickness: 18,
              },
            ],
          },
          options: {
            indexAxis: "y",
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { beginAtZero: true },
              y: { reverse: true, grid: { display: false } },
            },
          },
        });
      }

      if (summary.byShift.length) {
        renderChart("att-shift", {
          type: "doughnut",
          data: {
            labels: summary.byShift.map((item) => item.shift),
            datasets: [
              {
                data: summary.byShift.map((item) => item.records),
                backgroundColor: summary.byShift.map((_, index) =>
                  CHART_COLORS[index % CHART_COLORS.length],
                ),
                borderColor: "transparent",
                borderWidth: 2,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: "62%",
            plugins: { legend: { position: "bottom" } },
          },
        });
      }
    },
  });
}

export function render(state) {
  const options = optionsFor(state);
  return pageScaffold({
    meta,
    filters: state.filters.attend,
    options,
    page: "attend",
    actions: `<button type="button" class="btn btn-secondary" data-action="print">${icon("Printer", 16)} طباعة التقرير</button>`,
  });
}

export { mount };
