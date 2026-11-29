export type Verdict = "harmless" | "undetected" | "suspicious" | "malicious";
export type ThreatType = "none" | "phishing" | "malware" | "spam" | "other";
export type EngineCategory =
    | "harmless" | "undetected" | "suspicious" | "malicious" | "timeout" | "unknown";

export type EngineResult = {
    name: string;
    category: EngineCategory; 
    result: string;
};

export type ReportStats = {
    malicious: number;
    suspicious: number;
    harmless: number;
    undetected: number;
    timeout: number;
};

// for the scans table in supabase
export type Report = {
    id: string;
    qrCodeId: string;
    verdict: Verdict;
    threatType: ThreatType;
    createdAt: string;
    vtAnalysisAt: string;
    finalUrl: string;
    
    stats: ReportStats;
    
    flaggedEngines: EngineResult[];
    
    pageTitle: string | null;
    pageDescription: string | null;
};

// for the QR code table in supabase
export type QrCode = {
    id: string;
    url: string;
    hostname: string;
    registrableDomain: string | null;
    firstSeenAt: string;
    scanCount: number;
    latestVerdict: Verdict | null;
    latestThreatType: ThreatType | null;
    lastCheckedAt: string | null;
};

// for the domains table in supabase
export type DomainInfo = {
    domain: string; // registrable domain, lowercase (e.g. "example.com")
    registrar: string | null;
    abuseEmail: string | null;
    registeredAt: string | null;
    expiresAt: string | null;
    changedAt: string | null;
    nameservers: string[];
    rdapFound: boolean;
    fetchedAt: string;
};
