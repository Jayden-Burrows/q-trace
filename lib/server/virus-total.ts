import { NextResponse } from "next/server";
import { fail } from "@/lib/server/http";
import type { VtAnalysis, VtScanResponse, VtUrlReport } from "@/types/vt";

// Helpers shared by the VirusTotal routes (/api/external/virus-total and
// /api/qr-code/[id]/rescan). Every VT call counts against the public quota
// (4/min, 500/day).

const VT_BASE = "https://www.virustotal.com/api/v3";
const TIMEOUT_MS = 10_000;

// How long the client should wait between polls.
export const POLL_AFTER_SECONDS = 30;
const DEFAULT_RETRY_AFTER_SECONDS = 60;

// allow a little flexibility when checking that the URL report reflects the finished analysis.
const FRESHNESS_SLACK_SECONDS = 300;

export const ANALYSIS_ID = /^u-[0-9a-f]{64}-[0-9a-f]+$/i;

// Maps a non-OK VT response to a message. 404 is not handled in this
// function since it means something different for each API call.
export function upstreamFail(res: Response) {
    if (res.status === 429) {
        const retryAfter = Number(res.headers.get("retry-after"));
        return fail(
            429,
            "rate_limited",
            "Rate limit reached. Try again shortly.",
            Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : DEFAULT_RETRY_AFTER_SECONDS,
        );
    }
    console.error("VirusTotal returned", res.status);
    return fail(502, "upstream_error", "VirusTotal request failed.");
}

export function pending(analysisId: string, pollAfterSeconds = POLL_AFTER_SECONDS) {
    return NextResponse.json({ status: "pending", analysisId, pollAfterSeconds }, { status: 202 });
}

// VT url identifier: base64url of the URL with no padding
export function toVtId(href: string) {
    return Buffer.from(href).toString("base64url");
}

export function vtFetch(
    path: string,
    apiKey: string,
    init: { method?: string; body?: URLSearchParams; headers?: Record<string, string> } = {},
) {
    return fetch(`${VT_BASE}${path}`, {
        method: init.method ?? "GET",
        body: init.body,
        headers: { accept: "application/json", "x-apikey": apiKey, ...init.headers },
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
}

// Runs a handler with the API key and turns network failures and timeouts into JSON errors.
export async function guarded(run: (apiKey: string) => Promise<NextResponse>) {
    const apiKey = process.env.VIRUS_TOTAL_API_KEY;
    if (!apiKey) return fail(500, "upstream_error", "Server is missing its API key.");

    try {
        return await run(apiKey);
    } catch (e) {
        if (e instanceof DOMException && e.name === "TimeoutError") {
            return fail(504, "timeout", "VirusTotal took too long to respond.");
        }
        console.error("VirusTotal request failed", e);
        return fail(502, "upstream_error", "Could not reach VirusTotal.");
    }
}

async function readAnalysisId(res: Response): Promise<string | NextResponse> {
    const json = (await res.json().catch(() => null)) as VtScanResponse | null;
    const id = json?.data?.id;
    if (!id || !ANALYSIS_ID.test(id)) {
        return fail(502, "upstream_error", "VirusTotal returned an unexpected response.");
    }
    return id;
}

// 1) If rescan is true, asks VT to re-analyze the url and returns the analysis id.
// 2) If rescan is false (or VT has never seen the url), submits the url as new.
export async function startAnalysis(
    href: string,
    urlId: string,
    apiKey: string,
    rescan: boolean,
): Promise<string | NextResponse> {
    if (rescan) {
        const res = await vtFetch(`/urls/${urlId}/analyse`, apiKey, { method: "POST" });
        if (res.ok) return readAnalysisId(res);
        if (res.status !== 404) return upstreamFail(res);
    }

    const res = await vtFetch("/urls", apiKey, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ url: href }),
    });
    if (!res.ok) return upstreamFail(res);
    return readAnalysisId(res);
}

export type AnalysisCheck = { state: "pending" } | { state: "completed"; report: VtUrlReport };

// Is the analysis finished? If so, returns the URL report for it.
export async function checkAnalysis(analysisId: string, apiKey: string): Promise<AnalysisCheck | NextResponse> {
    const res = await vtFetch(`/analyses/${analysisId}`, apiKey);
    if (res.status === 404) return fail(404, "not_found", "That analysis does not exist.");
    if (!res.ok) return upstreamFail(res);

    const analysis = (await res.json()) as VtAnalysis;
    if (analysis.data.attributes.status !== "completed") return { state: "pending" };

    // Finished: fetch the normal URL report so the client always gets one shape.
    // The analysis response names the URL's id for us.
    const urlId = analysis.meta?.url_info?.id;
    if (!urlId) return fail(502, "upstream_error", "VirusTotal returned an unexpected response.");

    const reportRes = await vtFetch(`/urls/${urlId}`, apiKey);
    if (!reportRes.ok) return upstreamFail(reportRes);
    const report = (await reportRes.json()) as VtUrlReport;

    // The URL object can lag behind a just-finished analysis. Don't hand back
    // the previous scan as if it were the new one.
    if (report.data.attributes.last_analysis_date < analysis.data.attributes.date - FRESHNESS_SLACK_SECONDS) {
        return { state: "pending" };
    }

    return { state: "completed", report };
}
