"use client";

import { useInView } from "@/lib/useInView";

// Decorative phone-scanning-a-QR animation. The keyframes are in globals.css.
// - motion-safe: animations only run when the OS does not ask for reduced motion
//   (otherwise the demo shows a still frame: chip visible, scan line mid-code).
// - the animations are paused while the demo is off screen.
export default function ScanDemo({ url }: { url: string }) {
    const [ref, inView] = useInView<HTMLDivElement>();
    const paused = inView ? "" : "[animation-play-state:paused]";

    return (
        <div ref={ref} aria-hidden="true" className="relative mx-auto w-full max-w-md pt-12">
            <div className="absolute inset-x-0 top-0 flex justify-center">
                <span
                    className={`max-w-full truncate rounded-full border border-line bg-surface px-4 py-2 font-bold motion-safe:animate-scan-pop ${paused}`}
                >
                    {url}
                </span>
            </div>

            <div className="aspect-2/1 -rotate-3 rounded-[2rem] bg-ink p-3">
                <div className="grid h-full place-items-center rounded-3xl bg-[#2a332e]">
                    <div className="relative overflow-hidden rounded-xl border-4 border-lime p-2">
                        <div className="size-24 rounded-md border-4 border-surface bg-[repeating-conic-gradient(#111513_0_25%,#fcfdfb_0_50%)] bg-size-[14px_14px] sm:size-28" />
                        {/* The sweep: a box the size of the code that slides down, its bottom edge is the line. */}
                        <div
                            className={`pointer-events-none absolute inset-0 -translate-y-1/2 bg-linear-to-b from-transparent to-lime/25 motion-safe:animate-scan-sweep ${paused}`}
                        >
                            <span className="absolute inset-x-0 bottom-0 h-[3px] bg-lime shadow-[0_0_12px_var(--lime)]" />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
