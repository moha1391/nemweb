import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { Check, Loader2 } from "lucide-react";
import { AuthCard } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { cancelBooking, getBookingByToken } from "@/functions/booking";
import { formatWhen } from "@/lib/booking-time";

// The visitor's own link from the confirmation mail: see the booking, and cancel it in time.
export const Route = createFileRoute("/book/$slug_/afbestil")({
  validateSearch: z.object({ token: z.string().catch("") }),
  loaderDeps: ({ search }) => ({ token: search.token }),
  loader: ({ deps }) => (deps.token.length >= 10 ? getBookingByToken({ data: { token: deps.token } }) : null),
  head: () => ({ meta: [{ title: "Din booking" }, { name: "robots", content: "noindex" }, { name: "referrer", content: "no-referrer" }] }),
  component: Cancel,
});

function Cancel() {
  const b = Route.useLoaderData();
  const { token } = Route.useSearch();
  const [state, setState] = useState<"idle" | "busy" | "done" | { error: string }>("idle");
  if (!b) return <AuthCard title="Bookingen findes ikke"><p className="text-sm text-muted-foreground">Linket er forkert eller for gammelt. Kontakt virksomheden direkte.</p></AuthCard>;
  const cancelled = b.status === "cancelled" || state === "done";
  const late = Date.now() > b.cancelUntil;
  const go = async () => {
    setState("busy");
    const res = await cancelBooking({ data: { token } }).catch(() => ({ ok: false as const, error: "Det lykkedes ikke. Prøv igen." }));
    setState(res.ok ? "done" : { error: res.error });
  };
  return (
    <AuthCard title={cancelled ? "Din tid er afbestilt" : "Din booking"}>
      <div className="space-y-4 text-[15px]">
        <div className="rounded-xl bg-secondary p-4">
          <p className="font-semibold">{b.service} hos {b.site}</p>
          <p className="mt-1">{formatWhen(b.start)}{b.staff ? ` · ${b.staff}` : ""}</p>
        </div>
        {cancelled ? (
          <p className="flex items-center gap-2"><Check className="h-4 w-4 text-primary" /> Tiden er frigivet. Du har fået en bekræftelse på mail.</p>
        ) : late ? (
          <p className="text-muted-foreground">Det er for sent at afbestille online. Ring til {b.site}{b.phone ? ` på ${b.phone}` : ""}.</p>
        ) : (
          <>
            <p className="text-muted-foreground">Kan du ikke komme? Afbestil, så andre kan få tiden.</p>
            {typeof state === "object" && <p className="text-sm text-destructive" role="alert">{state.error}</p>}
            <Button variant="destructive" className="w-full" disabled={state === "busy"} onClick={() => void go()}>{state === "busy" && <Loader2 className="h-4 w-4 animate-spin" />} Afbestil tiden</Button>
          </>
        )}
      </div>
    </AuthCard>
  );
}
