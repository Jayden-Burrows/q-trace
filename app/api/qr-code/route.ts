import { NextResponse, type NextRequest } from "next/server";
import { fail } from "@/lib/server/http";
import { CARD_COLUMNS, isVerdict, isThreatType, readNumberParam, toQrCodeCard, type CardRow } from "@/lib/server/qr-codes";
import { getAdminClient } from "@/lib/server/supabase";
import { Paginated } from "@/types/api";
import type { QrCodeCard } from "@/types/domain";

const DEFAULT_PAGE_SIZE = 12;
const MAX_PAGE_SIZE = 24;

//   GET /api/qr-code
//        Takes:
//          - page?: a number representing the page of results to get
//          - pageSize?: a number representing the number of records that should be displayed in a page
//          - verdict?: a string representing the verdict of qr codes that should be collected
//          - threatType?: a string representing the threat type of qr codes that should be collected
//        Returns:
//          - a page of QR codes from qr_code_summary with newest analyses first.
//          - returns { items, page, pageSize, total } where total counts all matches.
export async function GET(req: NextRequest) {
    const supabase = getAdminClient();
    if (!supabase) return fail(500, "upstream_error", "Server is not connected to the database.");

    let params = req.nextUrl.searchParams;
    let page = readNumberParam(params.get("page"), 1, 1, 100);
    let pageSize = readNumberParam(params.get("pageSize"), DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE);

    let verdict = params.get("verdict");
    // if the verdict is defined but not valid, then fail
    if (verdict && !isVerdict(verdict)) return fail(400, "invalid_request", "Unknown verdict.");

    let threatType = params.get("threatType");
    if (threatType && !isThreatType(threatType)) return fail(400, "invalid_request", "Unknown threat type.");

    let query = supabase
        .from("qr_code_summary")
        .select(CARD_COLUMNS, { count: "exact" })
        .gt("scan_count", 0) // hides codes with only a screenshot (scan count = 0), which shouldn't happen hopefully
    if (verdict) {
        query = query.eq("latest_verdict", verdict);
    }
    if (threatType) {
        query = query.eq("latest_threat_type", threatType);
    }

    let { data, count, error } = await query
        .order("last_checked_at", { ascending: false })
        .range((page - 1) * pageSize, page * pageSize - 1)
        .overrideTypes<CardRow[]>();

    let items = data?.map(toQrCodeCard);
    if (error || !items) {
        console.error("QR code query failed", error);
        return fail(502, "upstream_error", "Could not load QR codes.");
    }

    return NextResponse.json<Paginated<QrCodeCard>>({
        items,
        page,
        pageSize,
        total: count ?? 0
    });
}