import { NextResponse, type NextRequest } from "next/server";
import { fail } from "@/lib/server/http";
import { captureScreenshot } from "@/lib/server/screenshots";
import { getAdminClient } from "@/lib/server/supabase";
import { parseHttpUrl } from "@/lib/url";
import type { ScreenshotResponse } from "@/types/api";

//   POST /api/external/site-shot   { url }
//        Returns a screenshot of the page. The capture, caching (24 h) and storage
//        logic lives in lib/server/screenshots.ts so the rescan route can reuse it.
export async function POST(req: NextRequest) {
    const apiKey = process.env.SITE_SHOT_API_KEY;
    const supabase = getAdminClient();
    if (!apiKey) return fail(500, "upstream_error", "Server is missing its screenshot API key.");
    if (!supabase) return fail(500, "upstream_error", "Server is not connected to the database.");

    const body = (await req.json().catch(() => null)) as { url?: unknown } | null;
    const url = parseHttpUrl(body?.url);
    if (!url) return fail(400, "invalid_url", "Missing or invalid url.");

    const outcome = await captureScreenshot(supabase, apiKey, url);
    if (!outcome.ok) return fail(outcome.status, outcome.code, outcome.message, outcome.retryAfterSeconds);
    return NextResponse.json<ScreenshotResponse>({ screenshot: outcome.screenshot });
}
