import type { ThreatType, Verdict } from "@/types/domain";

const STYLES: Record<Verdict, string> = {
  malicious: "bg-alarm-wash text-alarm-ink",
  suspicious: "bg-warn-wash text-warn-ink",
  harmless: "bg-lime-wash text-lime-ink",
  undetected: "bg-quiet-wash text-muted",
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// "Malicious · Phishing". The threat type is only added when it is specific.
export default function VerdictBadge({
  verdict,
  threatType,
}: {
  verdict: Verdict;
  threatType?: ThreatType | null;
}) {
  const specific = threatType && threatType !== "none" && threatType !== "other";
  return (
    <span className={`inline-block rounded-full px-3 py-1 text-sm font-bold ${STYLES[verdict]}`}>
      {cap(verdict)}
      {specific && <> &middot; {cap(threatType)}</>}
    </span>
  );
}
