import { dataNote } from "../components/states.js";
import { pageScaffold, mountPage } from "../components/page.js";
import { kpiCard, kpiGrid } from "../components/kpi.js";
import { chartCard, renderChart, CHART_COLORS } from "../components/chart.js";
import { tableCard, sortRows } from "../components/table.js";
import { icon } from "../utils/icons.js";
import {
  formatDate,
  formatDateRange,
  formatDecimal,
  formatNumber,
  formatPercent,
} from "../utils/formatters.js";
import { downloadCSV } from "../utils/csv.js";
import { downloadExcel } from "../utils/excel.js";
import { distinctValues } from "../analytics/filters.js";
import { summarizeAttend } from "../analytics/attend-analytics.js";
import { buildInsights } from "../analytics/insights.js";

export const meta = {
  title: "حضور وانصراف الموظفين",
  description:
    "تحليل الحضور والانصراف حسب الموظفين والورديات والتاريخ، مع حساب معدل الحضور ومؤشرات الأداء.",
};

/** @type {{ sort: { key: string, dir: string }, page: number, pageSize: number | "all" }} */
const ui = { sort: { key: "date", dir: "desc" }, page: 1, pageSize: 10 };
/** @type {{ sort: { key: string, dir: string }, page: number, pageSize: number | "all" }} */
const uiEmp = { sort: { key: "records", dir: "desc" }, page: 1, pageSize: 10 };
/** @type {{ sort: { key: string, dir: string }, page: number, pageSize: number | "all" }} */
const uiShift = { sort: { key: "records", dir: "desc" }, page: 1, pageSize: 10 };

function optionsFor(state) {
  return {
    date: true,
    search: { placeholder: "ابحث باسم الموظف أو الوردية" },
    employees: distinctValues(state.data.attend, (row) => row.employee).map((value) => ({
      value,
      label: value,
    })),
    shifts: distinctValues(state.data.attend, (row) => row.shift).map((value) => ({
      value,
      label: value,
    })),
    attendances: [
      { value: "حضور", label: "حضور" },
      { value: "تاخير", label: "تأخير" },
      { value: "غياب ب اذن", label: "غياب بإذن" },
      { value: "غياب بدون اذن", label: "غياب بدون إذن" },
    ],
  };
}

function compute(state, filters) {
  return summarizeAttend(filterAttend(state.data.attend, filters));
}

function filterAttend(rows, filters) {
  return rows.filter((row) => {
    if ((filters.from || filters.to) && !inDateRange(row.date, filters.from, filters.to)) {
      return false;
    }
    if (filters.employees && filters.employees.length && !filters.employees.includes(row.employee)) {
      return false;
    }
    if (filters.shifts && filters.shifts.length && !filters.shifts.includes(row.shift)) {
      return false;
    }
    if (
      filters.attendances &&
      filters.attendances.length &&
      !filters.attendances.includes(row.attendance)
    ) {
      return false;
    }
    if (
      filters.search &&
      !(
        (row.employee && row.employee.includes(filters.search)) ||
        (row.shift && row.shift.includes(filters.search)) ||
        (row.attendance && row.attendance.includes(filters.search))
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

function employeeStatsTable(summary) {
  const columns = [
    { key: "employee", label: "الموظف", sticky: true, render: (r) => `<strong>${r.employee}</strong>` },
    { key: "records", label: "السجلات", numeric: true, sortValue: (r) => r.records, render: (r) => formatNumber(r.records) },
    {
      key: "presentRecords",
      label: "حضور",
      numeric: true,
      sortValue: (r) => r.presentRecords,
      render: (r) => `<span class="badge badge-success">${formatNumber(r.presentRecords)}</span>`,
    },
    {
      key: "lateRecords",
      label: "تأخير",
      numeric: true,
      sortValue: (r) => r.lateRecords,
      render: (r) => `<span class="badge badge-warning">${formatNumber(r.lateRecords)}</span>`,
    },
    {
      key: "absentRecords",
      label: "غياب",
      numeric: true,
      sortValue: (r) => r.absentRecords,
      render: (r) => `<span class="badge badge-danger">${formatNumber(r.absentRecords)}</span>`,
    },
    {
      key: "attendanceRate",
      label: "معدل الحضور",
      numeric: true,
      sortValue: (r) => r.attendanceRate ?? -1,
      render: (r) => formatPercent(r.attendanceRate),
    },
    { key: "trips", label: "الرحلات", numeric: true, sortValue: (r) => r.trips, render: (r) => formatNumber(r.trips) },
    { key: "days", label: "الأيام", numeric: true, sortValue: (r) => r.days, render: (r) => formatNumber(r.days) },
    { key: "shifts", label: "الفترات", numeric: true, sortValue: (r) => r.shifts, render: (r) => formatNumber(r.shifts) },
  ];
  const rows = sortRows(summary.byEmployee, uiEmp.sort, columns);
  return tableCard({
    columns,
    rows,
    sort: uiEmp.sort,
    page: uiEmp.page,
    pageSize: uiEmp.pageSize,
    title: "إحصائيات الحضور والغياب لكل موظف",
    subtitle: "حضور، تأخير، غياب، رحلات، وأيام وفترات العمل",
    actions: `<span data-stats="employee" hidden></span>`,
  });
}

function shiftStatsTable(summary) {
  const columns = [
    { key: "shift", label: "الفترة / الوردية", sticky: true, render: (r) => `<strong>${r.shift}</strong>` },
    { key: "records", label: "السجلات", numeric: true, sortValue: (r) => r.records, render: (r) => formatNumber(r.records) },
    { key: "presentRecords", label: "حضور", numeric: true, sortValue: (r) => r.presentRecords, render: (r) => formatNumber(r.presentRecords) },
    { key: "lateRecords", label: "تأخير", numeric: true, sortValue: (r) => r.lateRecords, render: (r) => formatNumber(r.lateRecords) },
    { key: "absentRecords", label: "غياب", numeric: true, sortValue: (r) => r.absentRecords, render: (r) => formatNumber(r.absentRecords) },
    { key: "attendanceRate", label: "معدل الحضور", numeric: true, sortValue: (r) => r.attendanceRate ?? -1, render: (r) => formatPercent(r.attendanceRate) },
    { key: "trips", label: "الرحلات", numeric: true, sortValue: (r) => r.trips, render: (r) => formatNumber(r.trips) },
  ];
  const rows = sortRows(summary.byShift, uiShift.sort, columns);
  return tableCard({
    columns,
    rows,
    sort: uiShift.sort,
    page: uiShift.page,
    pageSize: uiShift.pageSize,
    title: "إحصائيات الفترات والورديات",
    subtitle: "توزيع الحضور والغياب والرحلات على فترات العمل",
    actions: `<span data-stats="shift" hidden></span>`,
  });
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
      note: `${formatNumber(summary.uniqueEmployees)} موظف فريد`,
      iconName: "FileText",
      accent: true,
      tooltip: "عدد صفوف الحضور المسجلة في الفترة المختارة",
    }),
    kpiCard({
      label: "الموظفون الفريدون",
      value: formatNumber(summary.uniqueEmployees),
      unit: "موظف",
      note: "كل موظف يُحتسب مرة واحدة",
      iconName: "Users",
      tooltip: "عدد الموظفين المميزين في السجلات",
    }),
    kpiCard({
      label: "الحضور",
      value: formatNumber(summary.presentRecords),
      unit: "سجل",
      note: formatPercent(summary.attendanceRate),
      iconName: "CheckCircle2",
      tooltip: "السجلات التي حالة حضورها 'حضور'",
    }),
    kpiCard({
      label: "تأخير",
      value: formatNumber(summary.lateRecords),
      unit: "سجل",
      iconName: "Clock",
      tooltip: "السجلات التي حالة حضورها 'تأخير'",
    }),
    kpiCard({
      label: "غياب بإذن",
      value: formatNumber(summary.absentWithPermissionRecords),
      unit: "سجل",
      iconName: "UserCheck",
      tooltip: "السجلات التي حالة حضورها 'غياب بإذن'",
    }),
    kpiCard({
      label: "غياب بدون إذن",
      value: formatNumber(summary.absentWithoutPermissionRecords),
      unit: "سجل",
      iconName: "AlertTriangle",
      tooltip: "السجلات التي حالة حضورها 'غياب بدون إذن'",
    }),
    kpiCard({
      label: "معدل الحضور",
      value: formatPercent(summary.attendanceRate),
      unit: "%",
      note: "الحضور والتأخير ÷ إجمالي السجلات",
      iconName: "TrendingUp",
      tooltip: "نسبة السجلات الصالحة (الحضور + التأخير + غياب بإذن) إلى إجمالي السجلات",
    }),
    kpiCard({
      label: "إجمالي الرحلات",
      value: formatNumber(summary.totalTrips),
      unit: "رحلة",
      note: "مجموع عدد الرحلات المسجلة",
      iconName: "TripOrigin",
      tooltip: "مجموع عمود عدد الرحلات للسجلات الصالحة فقط",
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
      key: "employee",
      label: "الموظف",
      sortable: true,
      render: (row) => `<span class="cell-main">${row.employee || "—"}</span>`,
    },
    {
      key: "attendance",
      label: "الحالة",
      sortable: true,
      render: (row) => {
        const badgeMap = {
          present: "badge-success",
          late: "badge-warning",
          absent_with_permission: "badge-info",
          absent_without_permission: "badge-danger",
        };
        const labelMap = {
          present: "حضور",
          late: "تأخير",
          absent_with_permission: "غياب بإذن",
          absent_without_permission: "غياب بدون إذن",
        };
        return `<span class="badge ${badgeMap[row.attendanceStatus] || "badge-neutral"}">${labelMap[row.attendanceStatus] || row.attendance || "—"}</span>`;
      },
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
  ];

  return `
    ${dataNote({
      iconName: "Info",
      text:
        "معدل الحضور يُحسب من <strong>حالة الحضور</strong> فقط (حضور / تأخير / غياب بإذن). أما <strong>عدد الرحلات</strong> فهو إضافة اختيارية؛ عدم تسجيله أو كونه صفرًا لا يعني غيابًا ولا يُعد مشكلة في جودة البيانات.",
    })}
    <div style="height:14px"></div>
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
        id: "att-employee",
        title: "الرحلات حسب الموظف",
        subtitle: "الموظفون الذين سجلوا رحلات فعلية فقط",
        empty: !summary.byEmployee.some((item) => item.trips > 0),
      })}
    </div>

    <div class="section chart-grid">
      ${chartCard({
        id: "att-shift",
        title: "التوزيع حسب الوردية",
        subtitle: "عدد السجلات في كل وردية",
        empty: summary.byShift.length === 0,
      })}
      ${chartCard({
        id: "att-status",
        title: "توزيع حالات الحضور",
        subtitle: "حضور، تأخير، غياب بإذن، غياب بدون إذن",
        empty: summary.totalRecords === 0,
      })}
    </div>

    <div class="section">
      ${employeeStatsTable(summary)}
    </div>

    <div class="section">
      ${shiftStatsTable(summary)}
    </div>

    <div class="section">
      ${tableCard({
        columns,
        rows,
        sort: ui.sort,
        page: ui.page,
        pageSize: ui.pageSize,
        title: "سجلات الحضور والانصراف",
        subtitle: "سجلات الموظفين بالتواريخ والورديات وحالات الحضور",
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
    { key: "employee", sortValue: (row) => row.employee || "" },
    { key: "attendance", sortValue: (row) => row.attendance || "" },
    { key: "shift", sortValue: (row) => row.shift || "" },
    { key: "trips", sortValue: (row) => row.trips ?? -1 },
  ];
  return sortRows(summary.rows, ui.sort, columns);
}

function bindContent(contentHost, summary, refresh) {
  contentHost.querySelectorAll("[data-sort-key]").forEach((button) => {
    button.addEventListener("click", () => {
      const table = button.closest(".table-card");
      const isEmp = table?.querySelector('[data-stats="employee"]');
      const isShift = table?.querySelector('[data-stats="shift"]');
      const sortState = isEmp ? uiEmp.sort : isShift ? uiShift.sort : ui.sort;
      const key = button.dataset.sortKey;
      if (sortState.key === key) sortState.dir = sortState.dir === "asc" ? "desc" : "asc";
      else {
        sortState.key = key;
        sortState.dir = "asc";
      }
      refresh();
    });
  });

  contentHost.querySelectorAll("[data-page]").forEach((button) => {
    button.addEventListener("click", () => {
      const table = button.closest(".table-card");
      const isEmp = table?.querySelector('[data-stats="employee"]');
      const isShift = table?.querySelector('[data-stats="shift"]');
      const page = Number(button.dataset.page) || 1;
      if (isEmp) uiEmp.page = page;
      else if (isShift) uiShift.page = page;
      else ui.page = page;
      refresh();
    });
  });

  contentHost.querySelectorAll("[data-page-size]")?.forEach((select) => {
    select.addEventListener("change", (event) => {
      const table = select.closest(".table-card");
      const isEmp = table?.querySelector('[data-stats="employee"]');
      const isShift = table?.querySelector('[data-stats="shift"]');
      const value = event.target.value === "all" ? "all" : Number(event.target.value);
      if (isEmp) { uiEmp.pageSize = value; uiEmp.page = 1; }
      else if (isShift) { uiShift.pageSize = value; uiShift.page = 1; }
      else { ui.pageSize = value; ui.page = 1; }
      refresh();
    });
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
    { label: "الموظف", value: (row) => row.employee || "" },
    { label: "الحالة", value: (row) => row.attendance || "" },
    { label: "الوردية", value: (row) => row.shift || "" },
    {
      label: "عدد الرحلات",
      value: (row) => (Number.isFinite(row.trips) ? row.trips : ""),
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
                label: "الحضور والتأخير",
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

      const employeesWithTrips = summary.byEmployee.filter((item) => item.trips > 0);
      if (employeesWithTrips.length) {
        renderChart("att-employee", {
          type: "bar",
          data: {
            labels: employeesWithTrips.map((item) => item.employee),
            datasets: [
              {
                label: "الرحلات",
                data: employeesWithTrips.map((item) => item.trips),
                backgroundColor: employeesWithTrips.map((_, index) =>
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

      if (summary.totalRecords > 0) {
        renderChart("att-status", {
          type: "doughnut",
          data: {
            labels: ["الحضور", "التأخير", "غياب بإذن", "غياب بدون إذن"],
            datasets: [
              {
                data: [
                  summary.presentRecords,
                  summary.lateRecords,
                  summary.absentWithPermissionRecords,
                  summary.absentWithoutPermissionRecords,
                ],
                backgroundColor: [
                  CHART_COLORS[3],
                  CHART_COLORS[5],
                  CHART_COLORS[6],
                  CHART_COLORS[2],
                ],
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
