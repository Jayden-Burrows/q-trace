import { NextResponse } from "next/server";
import { fail } from "@/lib/server/http";
import { CARD_COLUMNS, FLAGGED_VERDICTS, toQrCodeCard, type CardRow } from "@/lib/server/qr-codes";
import { getAdminClient } from "@/lib/server/supabase";
import type { StatsResponse } from "@/types/api";
import type { ThreatType } from "@/types/domain";

const DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

type DailyRow = { day: string; scans: number; flagged: number };
type ThreatRow = { threat_type: ThreatType; count: number };

//   GET /api/qr-code/stats
//        Get stats for the home page: totals, scans per day for the last 30 days (days without
//        scans are included as zeros, so a chart doesn't have to fill gaps), threat types
//        and the 5 most recently flagged codes. Cached for 5 minutes.
export async function GET() {
    const supabase = getAdminClient();
    if (!supabase) return fail(500, "upstream_error", "Server is not connected to the database.");

    // The last `DAYS` days, oldest first, as EST "YYYY-MM-DD" strings (the same form the view's day column has).
    let now = Date.parse(new Date(Date.now()).toLocaleString("en-US", {
        timeZone: "America/New_York"
    }))

    let dates: string[] = [];
    for (let i = 0; i < DAYS; i++) {
        let date = new Date(now - (DAYS - 1 - i) * DAY_MS).toISOString().slice(0, 10);
        dates.push(date);
    }

    let [daily, threats, codes, flagged, recent] = await Promise.all([
        supabase
            .from("daily_scan_stats")
            .select("day, scans, flagged")
            .gte("day", dates[0])
            .overrideTypes<DailyRow[]>(),
        
        supabase
            .from("threat_type_counts")
            .select("threat_type, count")
            .overrideTypes<ThreatRow[]>(),

        supabase
            .from("qr_code_summary")
            .select("id", { count: "exact", head: true })
            .gt("scan_count", 0),

        supabase
            .from("qr_code_summary")
            .select("id", { count: "exact", head: true })
            .gt("scan_count", 0)
            .in("latest_verdict", [...FLAGGED_VERDICTS]),

        supabase
            .from("qr_code_summary")
            .select(CARD_COLUMNS)
            .gt("scan_count", 0)
            .in("latest_verdict", [...FLAGGED_VERDICTS])
            .order("last_checked_at", { ascending: false })
            .limit(5)
            .overrideTypes<CardRow[]>(),
    ]);

    for (let result of [daily, threats, codes, flagged, recent]) {
        if (result.error) {
            console.error("Stats query failed", result.error);
            return fail(502, "upstream_error", "Could not load statistics.");
        }
    }

    let byDay = new Map(daily.data!.map(r => [r.day, r]));
    const scansPerDay = dates.map(date => ({
        date,
        scans: byDay.get(date)?.scans ?? 0,
        flagged: byDay.get(date)?.flagged ?? 0,
    }));

    const totalCodes = codes.count ?? 0;
    let flaggedCodes = flagged.count ?? 0;
    let flaggedPercent = totalCodes ? Math.round((flaggedCodes / totalCodes) * 100) : 0;
    let scansToday = scansPerDay[scansPerDay.length - 1].scans;
    
    const body: StatsResponse = {
        totals: {
            codes: totalCodes,
            flaggedPercent,
            scansToday
        },
        scansPerDay,
        threatTypes: threats.data!.map((r) => ({ type: r.threat_type, count: r.count })),
        recentFlagged: recent.data!.map(toQrCodeCard),
    };

    return NextResponse.json(body, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } });
}
