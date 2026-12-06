// Rescan a code that is already in the library.
//
// The browser only knows the code's sha-256 id, never its URL. This route looks the
// URL up in the database, so nothing the client sends decides what gets scanned.
//
//   POST /api/qr-code/[id]/rescan
//        Starts a new VirusTotal analysis. Returns 202 { status: "pending", analysisId,
//        pollAfterSeconds }, or 429 while the last scan is newer than the cooldown.
//        Also refreshes the code's screenshot in the background (reused if it is
//        under 24 hours old).
//
//   GET  /api/qr-code/[id]/rescan?analysisId=...
//        Polls the analysis. "pending" until VT finishes, then the new scan is saved and
//        { status: "completed" } is returned. No scan data comes back: the page reloads
//        GET /api/qr-code/[id], which keeps the full URL private.

import { after, NextResponse, type NextRequest } from "next/server";
import { toReportView } from "@/lib/report";
import { fail } from "@/lib/server/http";
import { ID_PATTERN } from "@/lib/server/qr-codes";
import { rescanCooldownRemaining, saveScan } from "@/lib/server/scans";
import { captureScreenshot } from "@/lib/server/screenshots";
import { getAdminClient, qrCodeId } from "@/lib/server/supabase";
import { ANALYSIS_ID, checkAnalysis, guarded, pending, startAnalysis, toVtId } from "@/lib/server/virus-total";
import { parseHttpUrl } from "@/lib/url";

// Every poll that finds VT still working costs one of the 4 requests/minute.
const RESCAN_POLL_SECONDS = 15;

type Context = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, { params }: Context) {
    const { id } = await params;
    if (!ID_PATTERN.test(id)) return fail(404, "not_found", "Not found.");

    const supabase = getAdminClient();
    if (!supabase) return fail(500, "upstream_error", "Server is not connected to the database.");

    // 1) The URL comes from the database, never from the request.
    const { data, error } = await supabase.from("qr_codes").select("url").eq("id", id).maybeSingle<{ url: string }>();
    if (error) {
        console.error("Could not look up the QR code", error);
        return fail(502, "upstream_error", "Could not load this QR code.");
    }
    const url = parseHttpUrl(data?.url);
    if (!url) return fail(404, "not_found", "Not found.");

    // 2) Cooldown. If the database can't answer, allow the scan.
    const waitSeconds = await rescanCooldownRemaining(supabase, id).catch((e) => {
        console.error("Could not check the rescan cooldown", e);
        return 0;
    });
    if (waitSeconds > 0) {
        return fail(429, "rate_limited", "This link was analyzed a moment ago. Try again shortly.", waitSeconds);
    }

    // 3) Ask VirusTotal to re-analyze (submits it as new if VT has never seen it).
    return guarded(async (apiKey) => {
        const analysisId = await startAnalysis(url.href, toVtId(url.href), apiKey, true);
        if (analysisId instanceof NextResponse) return analysisId;

        // Refresh the screenshot after the response is sent: a capture can take over a
        // minute. A cache hit costs nothing, so frequent rescans don't use up the quota.
        const shotKey = process.env.SITE_SHOT_API_KEY;
        if (shotKey) {
            after(async () => {
                const outcome = await captureScreenshot(supabase, shotKey, url);
                if (!outcome.ok) console.error("Screenshot refresh failed:", outcome.code);
            });
        }

        return pending(analysisId, RESCAN_POLL_SECONDS);
    });
}

export async function GET(req: NextRequest, { params }: Context) {
    const { id } = await params;
    if (!ID_PATTERN.test(id)) return fail(404, "not_found", "Not found.");

    const analysisId = req.nextUrl.searchParams.get("analysisId");
    if (!analysisId || !ANALYSIS_ID.test(analysisId)) {
        return fail(400, "invalid_request", "Missing or invalid analysisId.");
    }

    const supabase = getAdminClient();
    if (!supabase) return fail(500, "upstream_error", "Server is not connected to the database.");

    return guarded(async (apiKey) => {
        const result = await checkAnalysis(analysisId, apiKey);
        if (result instanceof NextResponse) return result;
        if (result.state === "pending") return pending(analysisId, RESCAN_POLL_SECONDS);

        // The analysis must be for this code, or any analysis id could write to any code.
        const view = toReportView(result.report);
        const reportUrl = parseHttpUrl(view.url);
        if (!reportUrl || qrCodeId(reportUrl.href) !== id) {
            return fail(400, "invalid_request", "That analysis is for a different link.");
        }

        try {
            await saveScan(supabase, view);
        } catch (e) {
            console.error("Could not save scan", e);
            return fail(502, "upstream_error", "The scan finished but could not be saved.");
        }
        return NextResponse.json({ status: "completed" });
    });
}
