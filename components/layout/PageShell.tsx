import type { ReactNode } from "react";

import type { Verdict } from "@/types/domain";
import NavBar from "./NavBar";
import WaveBackground from "./WaveBackground";

export default function PageShell({
  verdict = null,
  children,
}: {
  verdict?: Verdict | null;
  children: ReactNode;
}) {
  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-white">
      <WaveBackground verdict={verdict} />
      <NavBar />
      <main className="mx-auto w-full max-w-6xl px-4 pb-24 pt-2 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
