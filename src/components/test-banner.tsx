import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { FlaskConical } from "lucide-react";

// Over the owner's test version of their site, so it is never mistaken for the live one.
export function TestBanner({ siteId, children }: { siteId: string; children?: ReactNode }) {
  return (
    <div className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-2 bg-foreground px-4 py-2 text-[13px] text-background">
      <span className="flex items-center gap-2"><FlaskConical className="h-4 w-4 shrink-0" /><span><b>Testversion</b> – kun du kan se den. Beskeder og bookinger herfra er markeret som test og slettes, når siden udgives.</span></span>
      <span className="flex gap-2">
        {children}
        <Link to="/portal/sites/$siteId" params={{ siteId }} className="rounded-full bg-background px-3 py-1 font-semibold text-foreground">Redigér side</Link>
      </span>
    </div>
  );
}
