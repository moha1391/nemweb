import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { SiteRenderer } from "@/components/site-renderer";
import type { Site } from "@/lib/site";

/*
 * A design at full size. The site scrolls on its own, under a fixed bar with the actions,
 * so the bar never covers the page and the page is never cut off.
 */
export function DesignDialog({ site, title, onClose, children }: { site: Site | null; title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog open={!!site} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex h-[92dvh] max-w-5xl flex-col gap-0 overflow-hidden p-0">
        {/* Right padding leaves room for the dialog's own close button. */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-card py-3 pl-5 pr-14">
          <DialogTitle className="truncate text-base font-semibold">{title}</DialogTitle>
          <div className="flex shrink-0 gap-2">{children}</div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{site && <SiteRenderer site={site} />}</div>
      </DialogContent>
    </Dialog>
  );
}
