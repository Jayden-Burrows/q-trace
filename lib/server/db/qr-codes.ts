import type { SupabaseClient } from "@supabase/supabase-js";

import type { QrCodeCard, ThreatType, Verdict } from "@/types/domain";

// The columns of qr_code_summary that the public API returns for a code card.
export const CARD_COLUMNS = "id, hostname, latest_verdict, latest_threat_type, last_checked_at, scan_count";

// A row of qr_code_summary, limited to CARD_COLUMNS
export type CardRow = {
  id: string;
  hostname: string;
  latest_verdict: Verdict;
  latest_threat_type: ThreatType;
  last_checked_at: string;
  scan_count: number;
};

export function toQrCodeCard(row: CardRow): QrCodeCard {
  return {
    id: row.id,
    hostname: row.hostname,
    latestVerdict: row.latest_verdict,
    latestThreatType: row.latest_threat_type,
    lastCheckedAt: row.last_checked_at,
    scanCount: row.scan_count,
  };
}

export function screenshotPublicUrl(supabase: SupabaseClient, storagePath: string): string {
  return supabase.storage.from("screenshots").getPublicUrl(storagePath).data.publicUrl;
}
