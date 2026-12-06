import { formatEST } from "@/lib/utils/time";
import type { DomainInfo, ReportView } from "@/types/domain";

export const SAFE_BROWSING_REPORT_URL = "https://safebrowsing.google.com/safebrowsing/report_phish/";

const MAX_ENGINES_IN_REPORT = 15;

// One-sentence summary of how the engines voted.
export function buildOverview(view: ReportView): string {
  const { malicious, suspicious, harmless } = view.stats;

  if (malicious > 0 || suspicious > 0) {
    const parts: string[] = [];
    if (malicious > 0) parts.push(`${malicious} flagged it as malicious`);
    if (suspicious > 0) parts.push(`${suspicious} as suspicious`);
    return `Of ${view.totalEngines} engines that returned a verdict, ${parts.join(" and ")}. ${harmless} rated it harmless.`;
  }

  return `None of the ${view.totalEngines} engines that returned a verdict flagged this link. ${harmless} rated it harmless and the rest had no opinion.`;
}

function truncate(text: string, max: number): string {
  // Array.from keeps unicode characters whole when cutting the text
  const chars = Array.from(text);
  return chars.length > max ? `${chars.slice(0, max - 3).join("")}...` : text;
}

function isoDay(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString().slice(0, 10);
}

// Plain-text report to be pasted into Google's Safe Browsing report form.
export function buildReportText(view: ReportView, rdapInfo: DomainInfo | null): string {
  const { stats } = view;
  const lines: string[] = [
    "A link found through a QR code was flagged by security engines.",
    "",
    `URL: ${view.url}`,
  ];

  if (view.finalUrl !== view.url) lines.push(`Final destination: ${view.finalUrl}`);
  if (view.site.title) lines.push(`Page title: ${truncate(view.site.title, 120)}`);

  if (rdapInfo?.rdapFound) {
    if (rdapInfo.registrar) lines.push(`Registrar: ${truncate(rdapInfo.registrar, 120)}`);
    if (rdapInfo.registeredAt) lines.push(`Domain registered: ${isoDay(rdapInfo.registeredAt)}`);
    if (rdapInfo.expiresAt) lines.push(`Domain expires: ${isoDay(rdapInfo.expiresAt)}`);
  }

  lines.push(
    `Analyzed by VirusTotal: ${formatEST(view.analyzedAt)}`,
    `Result: ${stats.malicious} malicious, ${stats.suspicious} suspicious, ${stats.harmless} harmless, ${stats.undetected} undetected (${view.totalEngines} engines)`,
  );

  if (view.flaggedEngines.length > 0) {
    lines.push("", "Engines that flagged it:");
    for (const engine of view.flaggedEngines.slice(0, MAX_ENGINES_IN_REPORT)) {
      lines.push(`- ${engine.name}: ${engine.result}`);
    }
    if (view.flaggedEngines.length > MAX_ENGINES_IN_REPORT) {
      lines.push(`- and ${view.flaggedEngines.length - MAX_ENGINES_IN_REPORT} more`);
    }
  }

  lines.push("", "Where I found it: [describe where you saw the QR code]");

  return lines.join("\n");
}
