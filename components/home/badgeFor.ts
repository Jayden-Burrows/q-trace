import type { QrCodeCard } from "@/types/domain";

// Label and colours for a code in the "Recently flagged" list: the specific threat
// type (Phishing, Malware...) when there is one, otherwise the verdict.
export function badgeFor(code: QrCodeCard) {
  const specific = code.latestThreatType !== "none" && code.latestThreatType !== "other";
  const label = specific ? code.latestThreatType : code.latestVerdict;
  if (!label) return { label: "other", colors: "bg-warn-wash text-warn-ink" };
  const colors =
    code.latestVerdict === "malicious" ? "bg-alarm-wash text-alarm-ink" : "bg-warn-wash text-warn-ink";
  return { label: label.charAt(0).toUpperCase() + label.slice(1), colors };
}
