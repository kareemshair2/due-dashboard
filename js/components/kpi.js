import { icon } from "../utils/icons.js";
import { formatDelta, formatNumber } from "../utils/formatters.js";

export function deltaBadge(delta) {
  if (!delta) return "";
  const tone = delta.tone || "neutral";
  const value = delta.value;
  const label = Number.isFinite(value) ? formatDelta(value) : delta.label || "—";
  const iconName =
    !Number.isFinite(value) || value === 0 ? "Minus" : value > 0 ? "ArrowUpRight" : "ArrowDownRight";
  return `<span class="delta is-${tone}" title="${delta.label || formatDelta(value)}">${icon(iconName, 11)}${label}</span>`;
}

export function kpiCard({
  label,
  value,
  unit = "",
  note = "",
  iconName = "Circle",
  accent = false,
  tooltip = "",
  delta = null,
  sampleSize = null,
  description = "",
}) {
  return `
    <article class="kpi-card${accent ? " is-accent" : ""}">
      <div class="kpi-top">
        <span class="kpi-label" title="${tooltip || ""}">
          ${label}
          ${tooltip ? `<span class="info-dot" tabindex="0" data-tooltip="${tooltip}">${icon("CircleHelp", 12)}</span>` : ""}
        </span>
        <span class="kpi-icon">${icon(iconName, 14)}</span>
      </div>
      <div class="kpi-value-row">
        <span class="kpi-value">${value}</span>
        ${unit ? `<span class="kpi-unit">${unit}</span>` : ""}
      </div>
      ${description ? `<div class="kpi-description">${description}</div>` : ""}
      <div class="kpi-bottom">
        <span class="kpi-note">${note || sampleSize ? `مستند إلى ${formatNumber(sampleSize)} سجل` : "&nbsp;"}</span>
        ${deltaBadge(delta)}
      </div>
    </article>
  `;
}

export function kpiGrid(cards) {
  return `<div class="kpi-grid">${cards.join("")}</div>`;
}
