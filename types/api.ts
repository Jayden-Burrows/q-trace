import type { Report, QrCodeCard, DomainInfo, ThreatType } from "./domain";

export type ErrorCode =
    | "invalid_url" | "unsupported_protocol" | "rate_limited" | "invalid_request"
    | "upstream_error" | "not_found" | "timeout" | "bot_check_failed";

export type ApiError = {
    error: { code: ErrorCode; message: string; retryAfterSeconds?: number };
};

export type Paginated<T> = { items: T[]; page: number; pageSize: number; total: number };

// A report without "id", "qrCodeId", "createdAt", or "finalUrl"
export type ScanSummary = Omit<Report, "id" | "qrCodeId" | "createdAt" | "finalUrl"> & {
    redirectedTo: string | null;
}

export type CodeDetailResponse = {
    qrCode: QrCodeCard & {registrableDomain: string | null; firstSeenAt: string};
    scans: ScanSummary[];
    screenshot: { url: string; capturedAt: string } | null;
};

export type StatsResponse = {
    totals: { codes: number; flaggedPercent: number; scansToday: number };
    scansPerDay: { date: string; scans: number; flagged: number }[]; // one entry per day with zeros included
    threatTypes: { type: ThreatType; count: number }[];
    recentFlagged: QrCodeCard[];
};

export type ScreenshotResponse = {
    screenshot: { url: string; capturedAt: string; cached: boolean };
};

// domain is null when the host has no registrable domain (e.g. a bare IP address).
export type DomainResponse = { domain: DomainInfo | null };
