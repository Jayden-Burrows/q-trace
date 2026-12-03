import type { Verdict } from "@/types/domain";

const BACK = "M0 205C240 125 480 125 720 205S1200 285 1440 205C1680 125 1920 125 2160 205S2640 285 2880 205V320H0Z";
const FRONT = "M0 160C240 60 480 60 720 160S1200 260 1440 160C1680 60 1920 60 2160 160S2640 260 2880 160V320H0Z";

export default function WaveBackground({ verdict }: { verdict: Verdict | null }) {
    const state = verdict === "undetected" ? "idle" : (verdict ?? "idle");
    return (
        <div
            aria-hidden="true"
            data-verdict={state}
            className="wave-bg pointer-events-none fixed inset-x-0 bottom-0 -z-10 h-72 overflow-hidden"
        >
            <svg
                viewBox="0 0 2880 320"
                preserveAspectRatio="none"
                className="absolute bottom-0 left-0 h-full w-[200%] fill-(--wave-a) transition-colors duration-1000 motion-safe:animate-wave-drift-slow"
            >
                <path d={BACK} />
            </svg>
            <svg
                viewBox="0 0 2880 320"
                preserveAspectRatio="none"
                className="absolute bottom-0 left-0 h-full w-[200%] fill-(--wave-b) transition-colors duration-1000 motion-safe:animate-wave-drift"
            >
                <path d={FRONT} />
            </svg>
        </div>
    );
}
