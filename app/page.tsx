"use client"

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Bar, Doughnut } from "react-chartjs-2";
import ScanDemo from "@/components/home/ScanDemo";
import NavBar from "@/components/NavBar";
import {
  badgeFor,
  applyChartDefaults,
  BARCHART_OPTIONS,
  DONUT_CHART_OPTIONS,
  getBarchartData,
  getDonutChartData,
} from "@/lib/stats";
import { timeAgo } from "@/lib/time";
import type { StatsResponse } from "@/types/api";
import type { QrCodeCard } from "@/types/domain";
import WaveBackground from "@/components/bg/WaveBackground";

const CARD_STYLING = "rounded-2xl border border-(--line) bg-(--surface) p-5 sm:p-6";

export default function Home() {
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    applyChartDefaults();
    const controller = new AbortController();
    fetch("/api/qr-code/stats", { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setStats((await res.json()) as StatsResponse);
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError("Couldn't load the statistics.");
      });
    return () => controller.abort();
  }, []);

  const barData = useMemo(() => (stats ? getBarchartData(stats) : null), [stats]);
  const donutData = useMemo(() => (stats ? getDonutChartData(stats) : null), [stats]);
  const loading = !stats && !error;

  function getBarChart(stats: StatsResponse) {
    let labels = stats.scansPerDay.map(stat => stat.date);
    let validScans = stats.scansPerDay.map(stat => Math.max(0, stat.scans - stat.flagged));
    let flaggedScans = stats.scansPerDay.map(stat => stat.flagged);

  }

  return (
    <>
      <WaveBackground verdict={null}/>
      <NavBar />
      <main className="mx-auto w-full max-w-6xl px-4 pb-20 pt-6 sm:px-6 lg:px-8">
        {/* Hero */}
        <header className="mt-4 grid items-center gap-8 lg:mt-10 lg:grid-cols-2 lg:gap-10">
          <div className={`${CARD_STYLING} sm:p-10 lg:p-12`}>
            <h1 className="font-serif text-5xl leading-none tracking-tight sm:text-6xl lg:text-7xl">
              Trace your path.
            </h1>
            <p className="font-display mb-6 mt-4 text-lg italic sm:text-xl">
              Upload an image of a QR code to see where it leads before you open it.
            </p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link href="/upload" className="rounded-full bg-(--ink) px-6 py-3 font-bold text-(--lime)">
                Upload a QR code
              </Link>
              <Link href="/qr-code" className="font-bold underline underline-offset-4">
                Browse the library
              </Link>
            </div>
          </div>

          <ScanDemo url="https://jayden-burrows.me" />
        </header>

        {error && (
          <p role="alert" className={`${CARD_STYLING} mt-8 border-alarm-line bg-alarm-wash text-alarm-ink`}>
            {error}
          </p>
        )}

        {/* Numbers */}
        <section aria-label="Totals" className="mt-8 grid gap-4 sm:grid-cols-3">
          {[
            ["QR codes checked", stats?.totals.codes],
            ["Flagged", stats ? `${stats.totals.flaggedPercent}%` : undefined],
            ["Scans today", stats?.totals.scansToday],
          ].map(([label, value]) => (
            <div key={label} className={CARD_STYLING}>
              <p className="text-(--muted)">{label}</p>
              <p className="font-serif text-4xl">{value ?? "–"}</p>
            </div>
          ))}
        </section>

        {/* Charts: the wrapper's height decides the chart's size */}
        <section className="mt-4 grid gap-4 lg:grid-cols-5">
          <div className={`${CARD_STYLING} lg:col-span-3`}>
            <h2 className="font-serif text-xl">Scans over the last 30 days</h2>
            <p className="mb-4 text-sm text-(--muted)">Crimson marks flagged scans</p>
            <div className="relative h-52 sm:h-60">
              {barData ? (
                <Bar data={barData} options={BARCHART_OPTIONS} aria-label="Bar chart of scans per day for the last 30 days" role="img" />
              ) : (
                <div className={`h-full rounded-xl bg-(--canvas) ${loading ? "animate-pulse" : ""}`} />
              )}
            </div>
          </div>

          <div className={`${CARD_STYLING} lg:col-span-2`}>
            <h2 className="font-serif text-xl">Threat types</h2>
            <div className="relative mt-4 h-52 sm:h-60">
              {donutData && stats && stats.threatTypes.length > 0 ? (
                <Doughnut data={donutData} options={DONUT_CHART_OPTIONS} aria-label="Donut chart of threat types" role="img" />
              ) : (
                <div className={`grid h-full place-items-center rounded-xl bg-(--canvas) text-(--muted) ${loading ? "animate-pulse" : ""}`}>
                  {loading ? "" : "No flagged scans yet"}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Recently flagged: the 5 latest flagged codes, whatever day they were scanned */}
        <section className={`${CARD_STYLING} mt-4`}>
          <h2 className="mb-2 font-serif text-xl">Recently flagged</h2>
          {stats && stats.recentFlagged.length === 0 && <p className="py-3 text-(--muted)">Nothing flagged yet.</p>}
          <ul className="divide-y divide-(--line)">
            {stats?.recentFlagged.map((code) => {
              const badge = badgeFor(code);
              return (
                <li key={code.id} className="flex items-center justify-between gap-3 py-3">
                  <Link href={`/qr-code/${code.id}`} className="min-w-0 truncate font-bold hover:underline">
                    {code.hostname}
                  </Link>
                  <span className="flex shrink-0 items-center gap-3">
                    <span className={`rounded-full px-3 py-1 text-sm font-bold ${badge.colors}`}>{badge.label}</span>
                    <span className="hidden text-sm text-(--muted) sm:inline">{timeAgo(code.lastCheckedAt)}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      </main>
    </>
  );

}