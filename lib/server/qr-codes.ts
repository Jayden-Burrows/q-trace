import type { SupabaseClient } from "@supabase/supabase-js";
import type { QrCodeCard, ThreatType, Verdict } from "@/types/domain";

export const CARD_COLUMNS = "id, hostname, latest_verdict, latest_threat_type, last_checked_at, scan_count";

// A row of qr_code_summary but limited to the columns defined in the api route
export type CardRow = {
    id: string;
    hostname: string;
    latest_verdict: Verdict;
    latest_threat_type: ThreatType;
    last_checked_at: string;
    scan_count: number;
}

export function toQrCodeCard(r: CardRow): QrCodeCard {
    return {
        id: r.id,
        hostname: r.hostname,
        latestVerdict: r.latest_verdict,
        latestThreatType: r.latest_threat_type,
        lastCheckedAt: r.last_checked_at,
        scanCount: r.scan_count
    };
}

// define the possible values for verdicts, threat types, and flagged verdicts
export const VERDICTS: readonly Verdict[] = ["harmless", "undetected", "suspicious", "malicious"];
export const THREAT_TYPES: readonly ThreatType[] = ["none", "phishing", "malware", "spam", "other"];
export const FLAGGED_VERDICTS: readonly Verdict[] = ["malicious", "suspicious"];

export function isVerdict(v: string): v is Verdict {
    return (VERDICTS as readonly string[]).includes(v);
}

export function isThreatType(t: string): t is ThreatType {
    return (THREAT_TYPES as readonly string[]).includes(t);
}

// defined a regex for testing if a string could be sha-256
export const ID_PATTERN = /^[0-9a-f]{64}$/;

export function readNumberParam(raw: string | null, fallback: number, min: number, max: number): number {
    // if no query parameters (raw) is provided, then return the fallback number
    if (!raw) return fallback;
    let number = Math.floor(Number(raw));
    // if the query param (raw) is not finite, return the fallback
    if (!Number.isFinite(number)) return fallback;
    // return the number if it's between min and max
    // - if `number` is greater than `max`, return `max`
    // - else return min
    return Math.min(max, Math.max(min, number));
}

export function screenshotPublicUrl(supabase: SupabaseClient, storagePath: string): string {
    return supabase.storage.from("screenshots").getPublicUrl(storagePath).data.publicUrl;
}