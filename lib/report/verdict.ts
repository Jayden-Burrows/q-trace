import type { EngineResult, ReportStats, ThreatType, Verdict } from "@/types/domain";

// How many engines must call a link malicious before the verdict is "malicious".
const MALICIOUS_THRESHOLD = 3;

export const VERDICT_COPY: Record<Verdict, { heading: string; blurb: string }> = {
  malicious: {
    heading: "High-risk destination",
    blurb: "Several security engines flagged this link as malicious. Don't open it.",
  },
  suspicious: {
    heading: "Suspicious destination",
    blurb: "Some engines flagged this link. Be cautious and don't enter personal details.",
  },
  harmless: {
    heading: "No threats detected",
    blurb: "No engine flagged this link. That isn't a guarantee it's safe.",
  },
  undetected: {
    heading: "Not enough data",
    blurb: "The engines had no opinion on this link. Treat it as unverified.",
  },
};

export function getVerdict(stats: ReportStats): Verdict {
  if (stats.malicious >= MALICIOUS_THRESHOLD) return "malicious";
  if (stats.malicious > 0 || stats.suspicious > 0) return "suspicious";
  if (stats.harmless > 0) return "harmless";
  return "undetected";
}

const THREAT_RESULTS: { type: ThreatType; pattern: RegExp }[] = [
  { type: "phishing", pattern: /phish/i },
  { type: "malware", pattern: /malware/i },
  { type: "spam", pattern: /spam/i },
];

// The threat type most of the flagged engines agree on.
export function getThreatType(flaggedEngines: EngineResult[]): ThreatType {
  if (flaggedEngines.length === 0) return "none";

  let result: ThreatType = "other";
  let maxCount = 0;
  for (const { type, pattern } of THREAT_RESULTS) {
    const count = flaggedEngines.filter((engine) => pattern.test(engine.result)).length;
    if (count > maxCount) {
      result = type;
      maxCount = count;
    }
  }
  return result;
}
