// Every VT call counts against the public quota (4/min, 500/day), so the
// client should poll slowly and honor pollAfterSeconds / retryAfterSeconds.
//
// Whenever a report is returned as "completed", the server also saves it to the
// scans table. The saved data comes from VirusTotal's own response (including
// the URL), never from anything the browser sent. A failed save is logged but
// doesn't stop the report from reaching the client.
//
// A rescan is refused with 429 while the last analysis of the same URL is
// newer than RESCAN_COOLDOWN_SECONDS.
//
import { NextResponse, type NextRequest } from "next/server";
import { toReportView } from "@/lib/report";
import { fail } from "@/lib/server/http";
import { rescanCooldownRemaining, saveScan } from "@/lib/server/scans";
import { getAdminClient, qrCodeId } from "@/lib/server/supabase";
import {
    ANALYSIS_ID,
    checkAnalysis,
    guarded,
    pending,
    startAnalysis,
    toVtId,
    upstreamFail,
    vtFetch,
} from "@/lib/server/virus-total";
import { parseHttpUrl } from "@/lib/url";
import type { VtUrlReport } from "@/types/vt";

// A stored VT report older than this is treated as stale and re-analyzed.
const MAX_REPORT_AGE_SECONDS = 24 * 60 * 60; // 24 hours

const supabase = getAdminClient();

async function completed(report: VtUrlReport) {
    if (supabase) {
        try {
            await saveScan(supabase, toReportView(report));
        } catch (e) {
            console.error("Could not save scan", e)
        }
    }
    return NextResponse.json({ status: "completed", report });
}

// Since the client can be bypassed, the server rechecks the things that the client
// already did.
function parseUrl(raw: unknown): URL | NextResponse {
    const url = parseHttpUrl(raw);
    if (!url) return fail(400, "invalid_url", "Missing or invalid url.");
    return url;
}

//   POST /api/external/virus-total   { url, rescan? }
//        - rescan false/omitted: look up VirusTotal's stored report. If it is
//          fresh, return it. If it is stale, rescan it. If VT has never seen
//          the URL, submit it. Either way you get back "completed" or "pending".
//        - rescan true: ask VT to re-analyze (falls back to a normal submit if
//          VT has never seen the URL).
export async function POST(req: NextRequest) {
    return guarded(async (apiKey) => {
        const body = (await req.json().catch(() => null)) as { url?: unknown; rescan?: unknown } | null;

        const url = parseUrl(body?.url);
        if (url instanceof NextResponse) return url;

        const href = url.href;
        const urlId = toVtId(href);
        let rescan = body?.rescan === true;

        if (!rescan) {
            // 1) Does VT already have a report for this URL?
            const existing = await vtFetch(`/urls/${urlId}`, apiKey);

            if (existing.ok) {
                const report = (await existing.json()) as VtUrlReport;
                const ageSeconds = Date.now() / 1000 - report.data.attributes.last_analysis_date;
                if (ageSeconds <= MAX_REPORT_AGE_SECONDS) return completed(report);
                rescan = true; // known to VT, but too old to trust
            } else if (existing.status !== 404) {
                return upstreamFail(existing);
            }
            // 404: VT has never seen it, so continue to the submit part
        }

        if (rescan && supabase) {
            // The cooldown is looked up by the qr_codes id (sha-256 of the URL), not by VT's url id.
            let waitSeconds = await rescanCooldownRemaining(supabase, qrCodeId(href)).catch((e) => {
                // if there's an issue checking the cooldown with the database, then just
                // allow the scan
                console.error("Could not check the rescan cooldown", e);
                return 0;
            });
            if (waitSeconds > 0) {
                return fail(429, "rate_limited", "This link was analyzed a moment ago. Try again shortly.", waitSeconds);
            }
        }

        // 2) Submit it (new URL) or re-analyze it (rescan / stale)
        let analysisId = await startAnalysis(href, urlId, apiKey, rescan);
        if (analysisId instanceof NextResponse) return analysisId;
        return pending(analysisId);
    });
}

//   GET  /api/external/virus-total?analysisId=...
//        - poll an analysis. "pending" until VT finishes, then "completed"
//          with the full URL report.
export async function GET(req: NextRequest) {
    return guarded(async (apiKey) => {
        const analysisId = req.nextUrl.searchParams.get("analysisId");
        if (!analysisId || !ANALYSIS_ID.test(analysisId)) {
            return fail(400, "invalid_request", "Missing or invalid analysisId.");
        }

        const result = await checkAnalysis(analysisId, apiKey);
        if (result instanceof NextResponse) return result;
        if (result.state === "pending") return pending(analysisId);
        return completed(result.report);
    });
}
