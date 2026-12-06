import type { ThreatType, Verdict } from "@/types/domain";

// Values and rules shared by the browser and the server.

export const VERDICTS: readonly Verdict[] = ["harmless", "undetected", "suspicious", "malicious"];
export const THREAT_TYPES: readonly ThreatType[] = ["none", "phishing", "malware", "spam", "other"];
export const FLAGGED_VERDICTS: readonly Verdict[] = ["malicious", "suspicious"];

export function isVerdict(value: string): value is Verdict {
  return (VERDICTS as readonly string[]).includes(value);
}

export function isThreatType(value: string): value is ThreatType {
  return (THREAT_TYPES as readonly string[]).includes(value);
}

// A link analyzed less than this long ago can't be rescanned yet.
export const RESCAN_COOLDOWN_SECONDS = 10 * 60;
