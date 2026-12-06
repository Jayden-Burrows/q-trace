export type Verdict = "harmless" | "undetected" | "suspicious" | "malicious";
export type ThreatType = "none" | "phishing" | "malware" | "spam" | "other";
export type EngineCategory = "harmless" | "undetected" | "suspicious" | "malicious" | "timeout" | "unknown";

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

// A row of the qr_code_summary view in supabase as the
// public api returns it. The url field is excluded for privacy
// reasons since a full URL can hold sensitive user tokens.
export type QrCodeCard = {
  id: string;
  hostname: string;
  latestVerdict: Verdict | null;
  latestThreatType: ThreatType | null;
  lastCheckedAt: string | null;
  scanCount: number;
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

// A VirusTotal report reduced to what the app shows: counts, verdict, engines.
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
