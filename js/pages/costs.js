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
import { distinctValues, createFilters, buildChips, removeChip, countActiveFilters } from "../analytics/filters.js";
import { summarizeCosts, filterCosts } from "../analytics/costs-analytics.js";

export const meta = {
  title: "التكاليف",
  description: "لوحة ذكاء مالي وتحليل تكاليف التشغيل حسب البند والتصنيف والعربة والفترة الزمنية.",
};

const PERIODS = [
  { key: "all", label: "كل الفترات" },
  { key: "7", label: "7 أيام" },
  { key: "30", label: "30 يوم" },
  { key: "90", label: "90 يوم" },
  { key: "year", label: "هذا العام" },
  { key: "custom", label: "مخصص" },
];

const TREND_METRICS = [
  { key: "cost", label: "التكلفة (ج.م)" },
  { key: "records", label: "عدد البنود" },
];

/** @type {{ sort: { key: string, dir: string }, page: number, pageSize: number | "all" }} */
const ui = { sort: { key: "date", dir: "desc" }, page: 1, pageSize: 10 };
const uiItem = { sort: { key: "cost", dir: "desc" }, page: 1, pageSize: 10 };
const uiVehicle = { sort: { key: "cost", dir: "desc" }, page: 1, pageSize: 10 };

// Local (page-only) UI state for trend period/metric and drill-down
const local = {
  period: "all",
  metric: "cost",
  drill: null, // { type: 'vehicle'|'item'|'category'|'invalid', value }
  filters: createFilters(),
};

function optionsFor(state) {
  return {
    date: true,
    search: { placeholder: "ابحث بالبند أو العربية أو التصنيف" },
    vehicles: distinctValues(state.data.costs, (r) => r.vehicle).map((v) => ({ value: v, label: v })),
    categories: distinctValues(state.data.costs, (r) => r.category).map((v) => ({ value: v, label: v })),
    items: distinctValues(state.data.costs, (r) => r.item).map((v) => ({ value: v, label: v })),
  };
}

function applyPeriod() {
  const f = local.filters;
  f.from = "";
  f.to = "";
  if (local.period === "custom") return; // user sets from/to manually
  if (local.period === "all") return;
  const allDates = [...new Set(local._allRows.map((r) => r.date).filter(Boolean))].sort();
  if (!allDates.length) return;
  const last = allDates[allDates.length - 1];
  const end = new Date(`${last}T12:00:00Z`);
  if (Number.isNaN(end.getTime())) return;
  if (local.period === "year") {
    f.from = `${last.slice(0, 4)}-01-01`;
    f.to = last;
    return;
  }
  const days = Number(local.period);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  f.from = start.toISOString().slice(0, 10);
  f.to = last;
}

function compute(state) {
  local._allRows = state.data.costs || [];
  applyPeriod();
  const rows = filterCosts(local._allRows, local.filters);
  return summarizeCosts(rows, local._allRows, local.filters);
}

function filteredRowsForDrill(summary) {
  const d = local.drill;
  if (!d) return summary.rows;
  if (d.type === "invalid") return summary.rows.filter((r) => !Number.isFinite(r.cost));
  const attr = d.type === "vehicle" ? "vehicle" : d.type === "item" ? "item" : "category";
  return summary.rows.filter((r) => r[attr] === d.value);
}

function headerHtml(state, filters, summary) {
  const active = buildChips(filters, optionsFor(state));
  return `
    <div class="section" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:0">
      <div>
        <span class="card-title" style="font-size:22px">التحليل المالي للتكاليف</span>
        <span class="card-subtitle">قراءة تنفيذية لتكاليف التشغيل من تاب COSTS · ${formatDateRange(filters.from, filters.to)}</span>
      </div>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        <span class="badge badge-neutral">${formatNumber(summary.records)} سجل</span>
        ${countActiveFilters(filters) ? `<button type="button" class="btn btn-secondary btn-sm" data-action="clear-all">${icon("RotateCcw", 13)} مسح الفلاتر</button>` : ""}
        <button type="button" class="btn btn-secondary btn-sm" data-action="print">${icon("Printer", 13)} طباعة</button>
      </div>
    </div>
    <div class="section" style="margin-top:10px">
      <div class="card" style="padding:14px 16px">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px">
          <strong style="font-size:12.5px">الفترة:</strong>
          ${PERIODS.map((p) => `<button type="button" class="btn ${local.period === p.key ? "btn-solid" : "btn-secondary"} btn-sm" data-period="${p.key}">${p.label}</button>`).join("")}
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px">
          <strong style="font-size:12.5px">مقياس الاتجاه:</strong>
          ${TREND_METRICS.map((m) => `<button type="button" class="btn ${local.metric === m.key ? "btn-solid" : "btn-secondary"} btn-sm" data-metric="${m.key}">${m.label}</button>`).join("")}
        </div>
        ${local.period === "custom" ? `
          <div class="form-row" style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
            <label style="font-size:11.5px;color:var(--muted)">من<input class="input" type="date" data-custom-from value="${filters.from || ""}" style="display:block;margin-top:3px"></label>
            <label style="font-size:11.5px;color:var(--muted)">إلى<input class="input" type="date" data-custom-to value="${filters.to || ""}" style="display:block;margin-top:3px"></label>
          </div>
        ` : ""}
        ${active.length ? `
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">
            ${active.map((c) => `<button type="button" class="badge badge-orange" data-chip="${c.key}" data-chip-value="${c.value || ""}" style="cursor:pointer;border:0">${c.label} ×</button>`).join("")}
          </div>
        ` : ""}
      </div>
    </div>
  `;
}

function executiveHtml(summary) {
  const cards = [
    kpiCard({
      label: "إجمالي التكاليف التشغيلية",
      value: formatCurrency(summary.totalCost),
      note: `${formatNumber(summary.validRecords)} بند صالح من ${formatNumber(summary.records)}`,
      iconName: "CircleDollarSign",
      accent: true,
      delta: summary.delta,
      tooltip: "مجموع عمود التكلفة لجميع السجلات المفلترة",
      drill: "all",
    }),
    kpiCard({
      label: "متوسط تكلفة البند",
      value: formatDecimal2(summary.avgCost),
      unit: "ج.م",
      note: "إجمالي التكلفة ÷ عدد البنود الصالحة",
      iconName: "Gauge",
      tooltip: "لا يُحسب إذا لم توجد بنود ذات تكلفة رقمية صالحة",
    }),
    kpiCard({
      label: "أعلى عربة تكلفة",
      value: summary.topVehicle ? formatCurrency(summary.topVehicle.cost) : "—",
      note: summary.topVehicle ? summary.topVehicle.vehicle : "لا توجد بيانات",
      iconName: "Truck",
      tooltip: "العربة ذات أعلى إجمالي تكلفة في الفترة الحالية",
      drill: summary.topVehicle ? "vehicle:" + summary.topVehicle.vehicle : null,
    }),
    kpiCard({
      label: "أعلى بند إنفاق",
      value: summary.topItem ? formatCurrency(summary.topItem.cost) : "—",
      note: summary.topItem ? summary.topItem.item : "لا توجد بيانات",
      iconName: "FileText",
      tooltip: "البند ذو أعلى إجمالي تكلفة في الفترة الحالية",
      drill: summary.topItem ? "item:" + summary.topItem.item : null,
    }),
    kpiCard({
      label: "أنواع البنود / التصنيفات",
      value: `${formatNumber(summary.categoryCount)} / ${formatNumber(summary.itemCount)}`,
      note: `${formatNumber(summary.vehicleCount)} عربة مسجلة`,
      iconName: "Layers",
      tooltip: "عدد التصنيفات والبنود والعربات الفريدة في النتائج",
    }),
  ];
  return `<div class="section">${kpiGrid(cards)}</div>`;
}

function insightsHtml(summary) {
  if (!summary.insights.length) {
    return `<div class="table-empty">لا توجد ملاحظات مدعومة بالبيانات الحالية.</div>`;
  }
  return `
    <div class="insight-list">
      ${summary.insights
        .map((ins) => {
          const attrs = ins.detailFilter
            ? `data-insight-type="${ins.detailFilter.key}" data-insight-value="${ins.detailFilter.value || ""}" style="cursor:pointer"`
            : "";
          return `
            <div class="insight-item is-${ins.severity}" ${attrs}>
              <span class="insight-icon">${icon(ins.icon, 15)}</span>
              <div class="insight-copy">
                <div class="insight-title">${ins.title} · <span class="numeric">${ins.metric}</span></div>
                <div class="insight-text">${ins.text}</div>
                ${ins.action ? `<div class="insight-text" style="margin-top:4px"><strong>الإجراء المقترح:</strong> ${ins.action}</div>` : ""}
              </div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

function contentHtml(state) {
  const summary = compute(state);
  const drill = local.drill;
  const drillRows = filteredRowsForDrill(summary);

  return `
    ${headerHtml(state, local.filters, summary)}
    ${executiveHtml(summary)}

    <div class="section chart-grid">
      ${chartCard({
        id: "cost-trend",
        title: "اتجاه التكاليف",
        subtitle: "التكلفة اليومية أو عدد البنود مع اختيار الفترة",
        span: true,
        empty: summary.byDay.length === 0,
      })}
      ${chartCard({
        id: "cost-item",
        title: "توزيع الإنفاق حسب البند",
        subtitle: "أعلى البنود تكلفة",
        empty: summary.byItem.length === 0,
      })}
      ${chartCard({
        id: "cost-category",
        title: "توزيع أنواع البنود",
        subtitle: "حصة كل تصنيف من إجمالي التكاليف",
        empty: summary.byCategory.length === 0,
      })}
      ${chartCard({
        id: "cost-vehicle",
        title: "التكاليف حسب العربة",
        subtitle: "ترتيب تنازلي — اضغط على أي عربة لعرض سجلاتها",
        span: true,
        empty: summary.byVehicle.length === 0,
      })}
    </div>

    <div class="section insight-columns">
      <section class="card">
        <div class="card-head">
          <div class="card-head-copy">
            <span class="card-title">رؤى التكاليف والتنبيهات</span>
            <span class="card-subtitle">قواعد محسوبة من البيانات المفلترة دون افتراضات</span>
          </div>
        </div>
        <div class="card-body">${insightsHtml(summary)}</div>
      </section>
      <section class="card">
        <div class="card-head">
          <div class="card-head-copy">
            <span class="card-title">التكاليف حسب العربة</span>
            <span class="card-subtitle">اضغط على أي عربة لعرض سجلاتها</span>
          </div>
        </div>
        <div class="card-body">${vehicleRankHtml(summary)}</div>
      </section>
    </div>

    <div class="section">
      <div class="card" style="padding:12px 16px;display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <strong style="font-size:12.5px">بحث في السجلات:</strong>
        <input class="input" type="search" data-table-search placeholder="ابحث بالبند أو العربية أو التصنيف" value="${local.filters.search || ""}" style="min-width:260px;max-width:100%">
        <span class="muted" style="font-size:11.5px">يُطبَّق على الجدول والرسوم والمؤشرات</span>
      </div>
    </div>
    <div class="section">
      ${tableCard({
        columns: [
          { key: "date", label: "التاريخ", render: (r) => `<span class="cell-main">${formatDate(r.date)}</span><span class="cell-sub">صف ${r.__row}</span>` },
          { key: "vehicle", label: "اسم العربية", render: (r) => `<span class="cell-main">${r.vehicle || "—"}</span>` },
          { key: "category", label: "نوع البند", render: (r) => r.category || "—" },
          { key: "item", label: "البند", render: (r) => `<span class="cell-main">${r.item || "—"}</span>` },
          { key: "cost", label: "التكلفة", numeric: true, render: (r) => (Number.isFinite(r.cost) ? formatCurrency(r.cost) : `<span class="badge badge-warning">غير صالحة</span>`) },
          { key: "share", label: "النسبة", numeric: true, sortable: false, render: (r) => (summary.totalCost > 0 && Number.isFinite(r.cost) ? formatPercent((r.cost / summary.totalCost) * 100) : "—") },
        ],
        rows: sortRows(drillRows, ui.sort, [
          { key: "date", sortValue: (r) => r.date || "" },
          { key: "vehicle", sortValue: (r) => r.vehicle || "" },
          { key: "category", sortValue: (r) => r.category || "" },
          { key: "item", sortValue: (r) => r.item || "" },
          { key: "cost", sortValue: (r) => r.cost ?? -1 },
        ]),
        sort: ui.sort,
        page: ui.page,
        pageSize: ui.pageSize,
        title: drill ? `سجلات: ${drill.value || drill.label}` : "سجلات التكاليف التفصيلية",
        subtitle: formatDateRange(local.filters.from, local.filters.to),
        actions: `
          ${drill ? `<button type="button" class="btn btn-ghost btn-sm" data-action="clear-drill">${icon("X", 12)} إلغاء التحديد</button>` : ""}
          <button type="button" class="btn btn-secondary btn-sm" data-action="export-csv">${icon("Download", 13)} CSV</button>
          <button type="button" class="btn btn-secondary btn-sm" data-action="export-excel">${icon("FileSpreadsheet", 13)} Excel</button>
        `,
      })}
    </div>

    <div class="section">
      ${dataNote({
        iconName: "Info",
        text: "سياسة الحساب: تُقرأ فقط الأعمدة الخمسة <strong>التاريخ، اسم العربية، نوع البند، البند، التكلفة</strong>. لا توجد في تاب COSTS حقول للوقود أو المسافة أو الفرع، لذلك لا تُعرض مؤشرات <em>تكلفة الكيلومتر</em> أو <em>تكلفة الوقود</em> أو <em>متوسط تكلفة الرحلة</em> لتجنب احتساب قيم غير مدعومة بالبيانات.",
      })}
    </div>
  `;
}

function vehicleRankHtml(summary) {
  if (!summary.byVehicle.length) return `<div class="table-empty">لا توجد بيانات عربات.</div>`;
  const max = Math.max(1, ...summary.byVehicle.map((i) => i.cost));
  return `
    <div class="rank-list">
      ${summary.byVehicle
        .map(
          (item) => `
            <div class="rank-item" data-vehicle="${item.vehicle}" style="cursor:pointer">
              <span class="rank-label">${icon("Truck", 13)}<span>${item.vehicle}</span></span>
              <span class="rank-value">${formatCurrency(item.cost)}</span>
              <span class="rank-bar"><span style="width:${Math.round((item.cost / max) * 100)}%"></span></span>
            </div>
          `,
        )
        .join("")}
    </div>
  `;
}

function bindEvents(contentHost, summary, refresh) {
  contentHost.querySelectorAll("[data-period]").forEach((btn) => {
    btn.addEventListener("click", () => {
      local.period = btn.dataset.period;
      ui.page = 1;
      refresh();
    });
  });
  contentHost.querySelectorAll("[data-metric]").forEach((btn) => {
    btn.addEventListener("click", () => {
      local.metric = btn.dataset.metric;
      refresh();
    });
  });
  contentHost.querySelector("[data-custom-from]")?.addEventListener("change", (e) => {
    local.filters.from = e.target.value;
    refresh();
  });
  contentHost.querySelector("[data-custom-to]")?.addEventListener("change", (e) => {
    local.filters.to = e.target.value;
    refresh();
  });
  contentHost.querySelector("[data-table-search]")?.addEventListener("input", (e) => {
    local.filters.search = e.target.value.trim();
    ui.page = 1;
    refresh();
    const input = contentHost.querySelector("[data-table-search]");
    if (input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
  });
  contentHost.querySelector('[data-action="clear-all"]')?.addEventListener("click", () => {
    local.filters = createFilters();
    local.period = "all";
    local.drill = null;
    ui.page = 1;
    refresh();
  });
  contentHost.querySelectorAll("[data-chip]").forEach((chip) => {
    chip.addEventListener("click", () => {
      removeChip(local.filters, chip.dataset.chip, chip.dataset.chipValue || "");
      if (chip.dataset.chip === "range") local.period = "all";
      refresh();
    });
  });
  contentHost.querySelector('[data-action="clear-drill"]')?.addEventListener("click", () => {
    local.drill = null;
    ui.page = 1;
    refresh();
  });
  contentHost.querySelectorAll("[data-vehicle]").forEach((el) => {
    el.addEventListener("click", () => {
      local.drill = { type: "vehicle", value: el.dataset.vehicle, label: el.dataset.vehicle };
      ui.page = 1;
      refresh();
    });
  });
  contentHost.querySelectorAll("[data-insight-type]").forEach((el) => {
    el.addEventListener("click", () => {
      const type = el.dataset.insightType;
      if (type === "vehicles" || type === "items" || type === "categories") {
        local.drill = {
          type: type === "vehicles" ? "vehicle" : type === "items" ? "item" : "category",
          value: el.dataset.insightValue,
          label: el.dataset.insightValue,
        };
      } else if (type === "invalid") {
        local.drill = { type: "invalid", label: "تكلفة غير صالحة" };
      } else return;
      ui.page = 1;
      refresh();
    });
  });
  contentHost.querySelectorAll("[data-action^='drill-']").forEach((card) => {
    card.addEventListener("click", () => {
      const d = card.dataset.action.slice(6);
      if (d === "all") {
        local.drill = null;
        refresh();
        return;
      }
      const [type, ...rest] = d.split(":");
      const value = rest.join(":");
      if (!value) return;
      local.drill = { type, value, label: value };
      ui.page = 1;
      refresh();
    });
  });
  contentHost.querySelectorAll("[data-sort-key]").forEach((button) => {
    button.addEventListener("click", () => {
      const table = button.closest(".table-card");
      const isItem = table?.querySelector('[data-stats="item"]');
      const sortState = isItem ? uiItem.sort : ui.sort;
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
      const page = Number(button.dataset.page) || 1;
      if (isItem) uiItem.page = page;
      else ui.page = page;
      refresh();
    });
  });
  contentHost.querySelectorAll("[data-page-size]").forEach((select) => {
    select.addEventListener("change", (event) => {
      const value = event.target.value === "all" ? "all" : Number(event.target.value);
      ui.pageSize = value;
      ui.page = 1;
      refresh();
    });
  });
  const exportRows = () => sortRows(filteredRowsForDrill(summary), ui.sort, [
    { key: "date", sortValue: (r) => r.date || "" },
    { key: "vehicle", sortValue: (r) => r.vehicle || "" },
    { key: "category", sortValue: (r) => r.category || "" },
    { key: "item", sortValue: (r) => r.item || "" },
    { key: "cost", sortValue: (r) => r.cost ?? -1 },
  ]);
  contentHost.querySelector('[data-action="export-csv"]')?.addEventListener("click", () => {
    downloadCSV(`due-costs-${Date.now()}`, exportRows(), exportColumns());
  });
  contentHost.querySelector('[data-action="export-excel"]')?.addEventListener("click", () => {
    downloadExcel(`due-costs-${Date.now()}`, exportRows(), exportColumns());
  });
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

function mount(root, state) {
  mountPage(root, {
    state,
    page: "costs",
    options: optionsFor(state),
    renderContent: () => contentHtml(state),
    mountContent: (contentHost, filters, refresh) => {
      const summary = compute(state);
      bindEvents(contentHost, summary, refresh);

      if (summary.byDay.length) {
        const data = local.metric === "records"
          ? summary.byDay.map((d) => d.records)
          : summary.byDay.map((d) => d.cost);
        renderChart("cost-trend", {
          type: "line",
          data: {
            labels: summary.byDay.map((d) => formatDate(d.date)),
            datasets: [{
              label: TREND_METRICS.find((m) => m.key === local.metric).label,
              data,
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

      if (summary.byItem.length) {
        const items = summary.byItem.slice(0, 8);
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
              barThickness: 16,
            }],
          },
          options: {
            indexAxis: "y",
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            onClick: (evt, elements) => {
              const index = elements?.[0]?.index;
              if (index === undefined) return;
              local.drill = { type: "item", value: items[index].item, label: items[index].item };
              ui.page = 1;
              refresh();
            },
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

      if (summary.byVehicle.length) {
        const vehicles = summary.byVehicle.slice(0, 10);
        renderChart("cost-vehicle", {
          type: "bar",
          data: {
            labels: vehicles.map((v) => v.vehicle),
            datasets: [{
              label: "التكلفة (ج.م)",
              data: vehicles.map((v) => v.cost),
              backgroundColor: vehicles.map((_, idx) => idx === 0 ? CHART_COLORS[0] : "rgba(164, 14, 14, 0.32)"),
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
            onClick: (evt, elements) => {
              const index = elements?.[0]?.index;
              if (index === undefined) return;
              local.drill = { type: "vehicle", value: vehicles[index].vehicle, label: vehicles[index].vehicle };
              ui.page = 1;
              refresh();
            },
            scales: { x: { beginAtZero: true }, y: { reverse: true, grid: { display: false } } },
          },
        });
      }
    },
  });
}

export function render(state) {
  return pageScaffold({
    meta,
    filters: local.filters,
    options: optionsFor(state),
    page: "costs",
    actions: `<button type="button" class="btn btn-secondary" data-action="print">${icon("Printer", 16)} طباعة التقرير</button>`,
  });
}

export { mount };
