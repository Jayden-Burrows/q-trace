import type { DomainInfo, EngineCategory, EngineResult, ReportStats, ThreatType, Verdict } from "@/types/domain";
import type { VtUrlReport } from "@/types/vt";

export const SAFE_BROWSING_REPORT_URL = "https://safebrowsing.google.com/safebrowsing/report_phish/";

const MALICIOUS_THRESHOLD = 3;
const MAX_ENGINES_IN_REPORT = 15;

export const MAX_TITLE_CHARS = 200;
export const MAX_DESCRIPTION_CHARS = 500;

export type SiteInfo = {
    title: string | null;
    description: string | null;
};

export type ReportView = {
    url: string;
    hostname: string;
    finalUrl: string;
    analyzedAt: Date;
    stats: ReportStats;
    totalEngines: number; // total engines returning a verdict other than 'timeout'
    flagged: number; // malicious + suspicious
    verdict: Verdict;
    threatType: ThreatType;
    engines: EngineResult[]; // flagged first, then alphabetical
    flaggedEngines: EngineResult[];
    site: SiteInfo;
};

export const VERDICT_COPY: Record<Verdict, { heading: string; blurb: string }> = {
    malicious: {
        heading: "High-risk destination",
        blurb: "Several security engines flagged this link as malicious. Don't open it.",
    },
    suspicious: {
        heading: "Suspicious destination",
        blurb: "Some engines flagged this link. Be cautious and don't enter personal details.",
    },
    harmless: {
        heading: "No threats detected",
        blurb: "No engine flagged this link. That isn't a guarantee it's safe.",
    },
    undetected: {
        heading: "Not enough data",
        blurb: "The engines had no opinion on this link. Treat it as unverified.",
    },
};

const KNOWN_CATEGORIES = new Set<string>(["harmless", "undetected", "suspicious", "malicious", "timeout"]);

function normalizeCategory(raw: string): EngineCategory {
    return KNOWN_CATEGORIES.has(raw) ? (raw as EngineCategory) : "unknown";
}

// Order for displaying engines
const SEVERITY: Record<EngineCategory, number> = {
    malicious: 0,
    suspicious: 1,
    harmless: 2,
    undetected: 3,
    timeout: 4,
    unknown: 4
};

export function getVerdict(stats: ReportStats): Verdict {
    if (stats.malicious >= MALICIOUS_THRESHOLD) return "malicious";
    if (stats.malicious > 0 || stats.suspicious > 0) return "suspicious";
    if (stats.harmless > 0) return "harmless";
    return "undetected";
}

const THREAT_RESULTS: { type: ThreatType; pattern: RegExp }[] = [
    { type: "phishing", pattern: /phish/i },
    { type: "malware", pattern: /malware/i },
    { type: "spam", pattern: /spam/i },
]

export function getThreatType(flaggedEngines: EngineResult[]): ThreatType {
    if (flaggedEngines.length === 0) return "none";

    let result: ThreatType = "other";
    let maxCount = 0;
    for (let { type, pattern } of THREAT_RESULTS) {
        let count = flaggedEngines.filter(e => pattern.test(e.result)).length;
        if (count > maxCount) {
            result = type;
            maxCount = count;
        }
    }
    return result;
}

function firstMeta(meta: Record<string, string[]> | undefined, ...keys: string[]): string | null {
    for (let key of keys) {
        let value = meta?.[key]?.[0]?.trim();
        if (value) return value;
    }
    return null;
}

function hostnameOf(url: string): string {
    try {
        return new URL(url).hostname;
    } catch {
        return url;
    }
}


export function cleanText(raw: string | null | undefined, max: number) {
    if (!raw) return null;
    // strip the NUL character since it isn't allowed in PostgreSQL
    let cleaned = raw.replace(/\u0000/g, '').trim();
    if (!cleaned) return null;
    // using the array slice method to prevent splitting unicode characters
    return Array.from(cleaned).slice(0, max).join("");
}

export function toReportView(vt: VtUrlReport): ReportView {
    let attrs = vt.data.attributes;
    let s = attrs.last_analysis_stats;
    let stats: ReportStats = {
        malicious: s.malicious,
        suspicious: s.suspicious,
        harmless: s.harmless,
        undetected: s.undetected,
        timeout: s.timeout,
    };

    let engines: EngineResult[] = Object.values(attrs.last_analysis_results ?? {})
        .map(e => ({
            name: e.engine_name,
            category: normalizeCategory(e.category),
            result: e.result,
        }))
        .sort((a, b) => SEVERITY[a.category] - SEVERITY[b.category] || a.name.localeCompare(b.name));


    let flaggedEngines = engines.filter(e => e.category === "malicious" || e.category === "suspicious");
    let finalUrl = attrs.last_final_url ?? attrs.url;
    let title = cleanText(attrs.title, MAX_TITLE_CHARS);
    let description = cleanText(firstMeta(attrs.html_meta, "description", "og:description"), MAX_DESCRIPTION_CHARS);

    return {
        url: attrs.url,
        hostname: hostnameOf(attrs.url),
        finalUrl,
        analyzedAt: new Date(attrs.last_analysis_date * 1000),
        stats,
        totalEngines: stats.malicious + stats.suspicious + stats.harmless + stats.undetected,
        flagged: stats.malicious + stats.suspicious,
        verdict: getVerdict(stats),
        threatType: getThreatType(flaggedEngines),
        flaggedEngines,
        engines,
        site: {
            title,
            description
        },
    };
}

// "Feb 04, 2026 at 14:32 EST" (EDT in summer: the zone name comes from the date)
export function formatEST(date: Date): string {
    let day = date.toLocaleDateString("en-US", {
        month: "short",
        day: "2-digit",
        year: "numeric",
        timeZone: "America/New_York",
    });
    let time = date.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "America/New_York",
        timeZoneName: "short",
    });
    return `${day} at ${time}`;
}

export function buildOverview(view: ReportView): string {
    let { malicious, suspicious, harmless } = view.stats;

    if (malicious > 0 || suspicious > 0) {
        let parts: string[] = [];
        if (malicious > 0) parts.push(`${malicious} flagged it as malicious`);
        if (suspicious > 0) parts.push(`${suspicious} as suspicious`);
        return `Of ${view.totalEngines} engines that returned a verdict, ${parts.join(" and ")}. ${harmless} rated it harmless.`;
    }

    return `None of the ${view.totalEngines} engines that returned a verdict flagged this link. ${harmless} rated it harmless and the rest had no opinion.`;
}

function truncate(text: string, max: number): string {
     // split the string into an array to prevent splitting unicode chars when slicing
    let chars = Array.from(text);
    return chars.length > max ? `${chars.slice(0, max - 3).join("")}...` : text;
}

function isoDay(value: string): string {
    let d = new Date(value);
    return Number.isNaN(d.getTime()) ? value : d.toISOString().slice(0, 10);
}

// Build plain-text report to be pasted into Google's Safe Browsing report form.
export function buildReportText(view: ReportView, rdapInfo: DomainInfo | null): string {
    let { stats } = view;
    let lines: string[] = [
        "A link found through a QR code was flagged by security engines.",
        "",
        `URL: ${view.url}`,
    ];

    if (view.finalUrl !== view.url) lines.push(`Final destination: ${view.finalUrl}`);
    if (view.site.title) lines.push(`Page title: ${truncate(view.site.title, 120)}`);

    if (rdapInfo?.rdapFound) {
        if (rdapInfo.registrar) lines.push(`Registrar: ${truncate(rdapInfo.registrar, 120)}`);
        if (rdapInfo.registeredAt) lines.push(`Domain registered: ${isoDay(rdapInfo.registeredAt)}`);
        if (rdapInfo.expiresAt) lines.push(`Domain expires: ${isoDay(rdapInfo.expiresAt)}`);
    }

    lines.push(
        `Analyzed by VirusTotal: ${formatEST(view.analyzedAt)}`,
        `Result: ${stats.malicious} malicious, ${stats.suspicious} suspicious, ${stats.harmless} harmless, ${stats.undetected} undetected (${view.totalEngines} engines)`,
    );

    if (view.flaggedEngines.length > 0) {
        lines.push("", "Engines that flagged it:");
        for (let engine of view.flaggedEngines.slice(0, MAX_ENGINES_IN_REPORT)) {
            lines.push(`- ${engine.name}: ${engine.result}`);
        }
        if (view.flaggedEngines.length > MAX_ENGINES_IN_REPORT) {
            lines.push(`- and ${view.flaggedEngines.length - MAX_ENGINES_IN_REPORT} more`)
        }
    }

    lines.push("", "Where I found it: [describe where you saw the QR code]");

    return lines.join("\n");
}