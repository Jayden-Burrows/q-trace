import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  type ChartData,
  type ChartOptions,
  Legend,
  LinearScale,
  Title,
  Tooltip,
} from "chart.js";

import type { StatsResponse } from "@/types/api";
import type { ThreatType } from "@/types/domain";

// Chart.js setup and data builders for the home page charts.

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, ArcElement);

const INK = "#111513";
const FLAGGED = "#F63049";
const SURFACE = "#fcfdfb";

const THREAT_COLORS: Record<ThreatType, string> = {
  phishing: "#F63049",
  malware: "#892850",
  spam: "#101F36",
  other: "#8b948f",
  none: "#c9f25a",
};

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

// Call once in the browser: charts use the page's font and text colour.
export function applyChartDefaults() {
  ChartJS.defaults.font.family = getComputedStyle(document.body).fontFamily;
  ChartJS.defaults.color = "#5b6460";
}

function shortDay(isoDay: string): string {
  return new Date(`${isoDay}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

// ------------ Bar chart: scans per day ------------

export const BARCHART_OPTIONS: ChartOptions<"bar"> = {
  responsive: true,
  maintainAspectRatio: false,
  interaction: { mode: "index", intersect: false },
  plugins: { legend: { display: false } },
  scales: {
    x: { stacked: true, display: false, grid: { display: false } },
    y: { stacked: true, display: false, beginAtZero: true, grid: { display: false } },
  },
};

export function getBarchartData(stats: StatsResponse): ChartData<"bar", number[], string> {
  return {
    labels: stats.scansPerDay.map((d) => shortDay(d.date)),
    datasets: [
      {
        label: "Unflagged scans",
        data: stats.scansPerDay.map((d) => Math.max(0, d.scans - d.flagged)),
        backgroundColor: INK,
        borderRadius: 3,
        borderSkipped: false,
      },
      {
        label: "Flagged scans",
        data: stats.scansPerDay.map((d) => d.flagged),
        backgroundColor: FLAGGED,
        borderRadius: 3,
        borderSkipped: false,
      },
    ],
  };
}

// ------------ Donut chart: threat types ------------

export const DONUT_CHART_OPTIONS: ChartOptions<"doughnut"> = {
  responsive: true,
  maintainAspectRatio: false,
  cutout: "70%",
  plugins: {
    legend: { position: "right", labels: { usePointStyle: true, pointStyle: "circle" } },
  },
};

export function getDonutChartData(stats: StatsResponse): ChartData<"doughnut", number[], string> {
  return {
    labels: stats.threatTypes.map((t) => capitalize(t.type)),
    datasets: [
      {
        data: stats.threatTypes.map((t) => t.count),
        // by type, not by position, so phishing is always the same colour
        backgroundColor: stats.threatTypes.map((t) => THREAT_COLORS[t.type]),
        borderColor: SURFACE,
        borderWidth: 2,
      },
    ],
  };
}
