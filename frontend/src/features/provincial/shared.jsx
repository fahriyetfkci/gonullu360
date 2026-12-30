import React, { useEffect, useRef, useState } from "react";
import { Chart } from "chart.js/auto";
import { panelApi } from "./api";

export const formatNumber = new Intl.NumberFormat("tr-TR").format;
const day = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeZone: "Europe/Istanbul" });
export const formatDate = value => day.format(new Date(value));
export const longDate = value => new Intl.DateTimeFormat("tr-TR", {
  day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Istanbul",
}).format(new Date(value));
export const dateKey = (year, month, date) => [
  year, String(month + 1).padStart(2, "0"), String(date).padStart(2, "0"),
].join("-");

export function usePanelData(path, revision = 0) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!path) return undefined;
    const controller = new AbortController();
    panelApi(path, { signal: controller.signal }).then(
      data => { if (!controller.signal.aborted) setResult({ path, data }); },
      error => {
        if (!controller.signal.aborted) {
          setResult({ path, error: error.message });
        }
      },
    );
    return () => controller.abort();
  }, [path, revision]);
  return result?.path === path ? result : {};
}

export function DataState({ data, error, children }) {
  if (error) return <p className="screen-message error" role="alert">{error}</p>;
  return data ? children(data) : <p className="screen-message" role="status">Yükleniyor…</p>;
}

export function Card({ title, subtitle, actions, className = "", children }) {
  return <section className={"card " + className}>
    <header className="card-head">
      <div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
      {actions}
    </header>
    {children}
  </section>;
}

export function Tabs({ value, options, onChange, label }) {
  return <div className="tabs" role="group" aria-label={label}>
    {options.map(option => <button key={option} aria-pressed={option === value} onClick={() => onChange(option)}>{option}</button>)}
  </div>;
}

export function SeriesChart({ labels, series, label, type = "line", maxBarThickness, showLastPoint = false, legendAlignment }) {
  const canvas = useRef(null);
  useEffect(() => {
    const styles = getComputedStyle(canvas.current);
    const muted = styles.getPropertyValue("--muted").trim();
    const border = styles.getPropertyValue("--border").trim();
    const colors = ["#00a4a3", "#7bc300", "#d78316"];
    const chart = new Chart(canvas.current, {
      type,
      data: {
        labels,
        datasets: series.map((dataset, index) => {
          const color = dataset.color ?? colors[index];
          return {
            label: dataset.name, data: dataset.values, borderColor: dataset.barColors ?? color,
            backgroundColor: dataset.barColors ?? (type === "line" ? color + "19" : color),
            fill: type === "line" && series.length === 1, borderWidth: 2,
            pointRadius: showLastPoint ? context => context.dataIndex === labels.length - 1 ? 3 : 0 : 0,
            pointHoverRadius: 4, borderRadius: 4, maxBarThickness,
          };
        }),
      },
      options: {
        animation: false, responsive: true, maintainAspectRatio: false,
        interaction: { intersect: false, mode: "index" },
        plugins: { legend: {
          display: series.length > 1, position: "bottom",
          labels: { color: muted, ...(legendAlignment ? { boxWidth: 8, boxHeight: 8 } : {}) },
          ...(legendAlignment ? { align: legendAlignment } : {}),
        } },
        scales: {
          x: { grid: { display: false }, ticks: { color: muted } },
          y: { beginAtZero: true, grid: { color: border }, ticks: { precision: 0, color: muted } },
        },
      },
    });
    const redraw = () => {
      const tokens = getComputedStyle(canvas.current);
      const nextMuted = tokens.getPropertyValue("--muted").trim();
      chart.options.plugins.legend.labels.color = nextMuted;
      chart.options.scales.x.ticks.color = nextMuted;
      chart.options.scales.y.ticks.color = nextMuted;
      chart.options.scales.y.grid.color = tokens.getPropertyValue("--border").trim();
      chart.update("none");
    };
    const observer = new MutationObserver(redraw);
    observer.observe(canvas.current.closest(".provincial-panel"), { attributes: true, attributeFilter: ["data-theme"] });
    return () => { observer.disconnect(); chart.destroy(); };
  }, [labels, series, type, maxBarThickness, showLastPoint, legendAlignment]);
  return <div className="chart"><canvas ref={canvas} role="img" aria-label={label} /></div>;
}
