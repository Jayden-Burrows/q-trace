import { QRCodeSVG } from "qrcode.react";

// A QR code drawn in the browser, never stored. It points at the app's own
// detail page, not at the potentially harmful url
export default function QrThumb({ path }: { path: string }) {
  const value = typeof window === "undefined" ? path : `${window.location.origin}${path}`;
  return (
    <div className="rounded-xl border border-line bg-surface p-2">
      <QRCodeSVG
        value={value}
        size={256}
        level="M"
        marginSize={0}
        bgColor="#fcfdfb"
        fgColor="#111513"
        aria-hidden="true"
        className="block h-auto w-full"
      />
    </div>
  );
}
