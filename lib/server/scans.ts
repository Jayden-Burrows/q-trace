import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReportView } from "@/lib/report";
import { qrCodeId } from "@/lib/server/supabase";
import { parseHttpUrl, registrableDomainOf } from "@/lib/url";

// A url VirusTotal analyzed less than this long ago can't be rescanned yet.
export const RESCAN_COOLDOWN_SECONDS = 10 * 60;

// qr_codes is the parent of scans and screenshots, so ensure a qr code's row exists first
// Returns the QR code's row id 
export async function ensureQrCode(supabase: SupabaseClient, url: URL): Promise<string> {
    const id = qrCodeId(url.href);
    const { error } = await supabase.from("qr_codes").upsert(
        {
            id,
            url: url.href,
            hostname: url.hostname,
            registrable_domain: registrableDomainOf(url.hostname),
        },
        { onConflict: "id", ignoreDuplicates: true },
    );
    if (error) throw error;
    return id;
}

// Stores one completed VirusTotal analysis. Can be called repeatedly for the same analysis as
// (qr_code_id, vt_analysis_at) is unique and a duplicate is ignored.
export async function saveScan(supabase: SupabaseClient, view: ReportView): Promise<void> {
    const url = parseHttpUrl(view.url);
    if (!url) throw new Error("The report's URL is not a valid http(s) URL");

    const qrId = await ensureQrCode(supabase, url);
    const { error } = await supabase.from("scans").upsert(
        {
            qr_code_id: qrId,
            verdict: view.verdict,
            threat_type: view.threatType,
            vt_analysis_at: view.analyzedAt.toISOString(),
            final_url: view.finalUrl,
            malicious: view.stats.malicious,
            suspicious: view.stats.suspicious,
            harmless: view.stats.harmless,
            undetected: view.stats.undetected,
            timeout: view.stats.timeout,
            flagged_engines: view.flaggedEngines,
            page_title: view.site.title,
            page_description: view.site.description,
        },
        { onConflict: "qr_code_id,vt_analysis_at", ignoreDuplicates: true },
    );
    if (error) throw error;
}

// Get the number of seconds until this URL may be rescanned
// Returns 0 when it can be rescanned now (or was never scanned)
export async function rescanCooldownRemaining(supabase: SupabaseClient, url: URL): Promise<number> {
    const { data, error } = await supabase
        .from("scans")
        .select("vt_analysis_at")
        .eq("qr_code_id", qrCodeId(url.href))
        .order("vt_analysis_at", { ascending: false })
        .limit(1)
        .maybeSingle<{ vt_analysis_at: string }>();
    if (error) throw error;
    if (!data) return 0;

    const elapsedSeconds = (Date.now() - new Date(data.vt_analysis_at).getTime()) / 1000;
    return Math.max(0, Math.ceil(RESCAN_COOLDOWN_SECONDS - elapsedSeconds));
}
