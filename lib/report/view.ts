import type { EngineCategory, EngineResult, ReportStats, ReportView } from "@/types/domain";
import type { VtUrlReport } from "@/types/external/vt";
import { getThreatType, getVerdict } from "./verdict";

export const MAX_TITLE_CHARS = 200;
export const MAX_DESCRIPTION_CHARS = 500;

const KNOWN_CATEGORIES = new Set<string>(["harmless", "undetected", "suspicious", "malicious", "timeout"]);

function normalizeCategory(raw: string): EngineCategory {
  return KNOWN_CATEGORIES.has(raw) ? (raw as EngineCategory) : "unknown";
}

// Order for displaying engines: most severe first
const SEVERITY: Record<EngineCategory, number> = {
  malicious: 0,
  suspicious: 1,
  harmless: 2,
  undetected: 3,
  timeout: 4,
  unknown: 4,
};

function firstMeta(meta: Record<string, string[]> | undefined, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = meta?.[key]?.[0]?.trim();
    if (value) return value;
  }
  return null;
}

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export function cleanText(raw: string | null | undefined, max: number) {
  if (!raw) return null;
  // strip the NUL character since it isn't allowed in PostgreSQL
  const cleaned = raw.replace(/\u0000/g, "").trim();
  if (!cleaned) return null;
  // Array.from keeps unicode characters whole when cutting the text
  return Array.from(cleaned).slice(0, max).join("");
}

// Raw VirusTotal report -> the app's ReportView.
export function toReportView(vt: VtUrlReport): ReportView {
  const attrs = vt.data.attributes;
  const s = attrs.last_analysis_stats;
  const stats: ReportStats = {
    malicious: s.malicious,
    suspicious: s.suspicious,
    harmless: s.harmless,
    undetected: s.undetected,
    timeout: s.timeout,
  };

  const engines: EngineResult[] = Object.values(attrs.last_analysis_results ?? {})
    .map((e) => ({
      name: e.engine_name,
      category: normalizeCategory(e.category),
      result: e.result,
    }))
    .sort((a, b) => SEVERITY[a.category] - SEVERITY[b.category] || a.name.localeCompare(b.name));

  const flaggedEngines = engines.filter((e) => e.category === "malicious" || e.category === "suspicious");
  const description = firstMeta(attrs.html_meta, "description", "og:description");

  return {
    url: attrs.url,
    hostname: hostnameOf(attrs.url),
    finalUrl: attrs.last_final_url ?? attrs.url,
    analyzedAt: new Date(attrs.last_analysis_date * 1000),
    stats,
    totalEngines: stats.malicious + stats.suspicious + stats.harmless + stats.undetected,
    flagged: stats.malicious + stats.suspicious,
    verdict: getVerdict(stats),
    threatType: getThreatType(flaggedEngines),
    flaggedEngines,
    engines,
    site: {
      title: cleanText(attrs.title, MAX_TITLE_CHARS),
      description: cleanText(description, MAX_DESCRIPTION_CHARS),
    },
  };
}
