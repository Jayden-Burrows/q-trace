import { NextResponse, type NextRequest } from "next/server";
import { fail } from "@/lib/server/http";
import { CARD_COLUMNS, ID_PATTERN, screenshotPublicUrl, toQrCodeCard, type CardRow } from "@/lib/server/qr-codes";
import { getAdminClient } from "@/lib/server/supabase";
import type { CodeDetailResponse } from "@/types/api";
import type { EngineResult, ThreatType, Verdict } from "@/types/domain";

type DomainInfo = {
    registrable_domain: string | null;
    first_seen_at: string;
};

type SummaryRow = CardRow & DomainInfo;

type ScanRow = {
    vt_analysis_at: string;
    verdict: Verdict;
    threat_type: ThreatType;
    malicious: number;
    suspicious: number;
    harmless: number;
    undetected: number;
    timeout: number;
    flagged_engines: EngineResult[];
    page_title: string | null;
    page_description: string | null;
    final_url: string;
}

// How many scans to return for the timeline, newest first.
const MAX_SCANS = 30;

type ShotRow = {
    storage_path: string;
    captured_at: string;
};

function hostNameOf(url: string): string | null {
    try {
        return new URL(url).hostname;
    } catch {
        return null;
    }
}

//   GET /api/qr-code/[id]
//        One QR code with its scans (newest first, scans[0] is the latest) and its latest
//        screenshot. [id] is the sha-256 id from the table. The full URL and final URL are
//        never returned: the response carries the hostname and, when the link ended on a
//        different host, that host as redirectedTo.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    let { id } = await params;
    if (!ID_PATTERN.test(id)) return fail(404, "not_found", "Not found.");

    const supabase = getAdminClient();
    if (!supabase) return fail(500, "upstream_error", "Server is not connected to the database.");

    let [summary, scan, shot] = await Promise.all([
        supabase
            .from("qr_code_summary")
            .select(`${CARD_COLUMNS}, registrable_domain, first_seen_at`)
            .eq("id", id)
            .maybeSingle<SummaryRow>(),

        supabase
            .from("scans")
            .select("vt_analysis_at, verdict, threat_type, malicious, suspicious, harmless, undetected, timeout, flagged_engines, page_title, page_description, final_url")
            .eq("qr_code_id", id)
            .order("vt_analysis_at", { ascending: false })
            .limit(MAX_SCANS)
            .overrideTypes<ScanRow[]>(),

        supabase
            .from("screenshots")
            .select("storage_path, captured_at")
            .eq("qr_code_id", id)
            .order("captured_at", { ascending: false })
            .limit(1)
            .maybeSingle<ShotRow>()
    ]);

    // A database error is not "not found": report it as an error instead of hiding it behind a 404.
    for (let result of [summary, scan, shot]) {
        if (result.error) {
            console.error("QR code detail query failed", result.error);
            return fail(502, "upstream_error", "Could not load this QR code.");
        }
    }
    // scan.data is an array now, so "no scans" is an empty array, not null.
    if (!summary.data || !scan.data || scan.data.length === 0) return fail(404, "not_found", "Not found.");

    let s = summary.data;
    let sc = scan.data;

    return NextResponse.json<CodeDetailResponse>({
        qrCode: { ...toQrCodeCard(s), registrableDomain: s.registrable_domain, firstSeenAt: s.first_seen_at },
        scans: sc.map(scanRow => {
            let finalHost = hostNameOf(scanRow.final_url);
            return {
            vtAnalysisAt: scanRow.vt_analysis_at,
            verdict: scanRow.verdict,
            threatType: scanRow.threat_type,
            stats: {
                malicious: scanRow.malicious,
                suspicious: scanRow.suspicious,
                harmless: scanRow.harmless,
                undetected: scanRow.undetected,
                timeout: scanRow.timeout,
            },
            flaggedEngines: scanRow.flagged_engines,
            pageTitle: scanRow.page_title,
            pageDescription: scanRow.page_description,
            redirectedTo: finalHost && finalHost !== s.hostname ? finalHost : null,
            };
        }),
        screenshot: shot.data
            ? { url: screenshotPublicUrl(supabase, shot.data.storage_path), capturedAt: shot.data.captured_at }
            : null,
    });
}