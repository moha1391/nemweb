import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { AuthCard, FormError } from "@/components/auth-card";
import { portalClaimImpersonation } from "@/functions/portal";

// Landing page for the admin's "log ind som kunde" link.
export const Route = createFileRoute("/portal/som-kunde")({
  validateSearch: z.object({ token: z.string().catch("") }),
  head: () => ({ meta: [{ name: "referrer", content: "no-referrer" }] }),
  loaderDeps: ({ search }) => ({ token: search.token }),
  loader: async ({ deps }) => {
    const res = deps.token ? await portalClaimImpersonation({ data: { token: deps.token } }).catch(() => ({ ok: false })) : { ok: false };
    if (res.ok) throw redirect({ to: "/portal" });
  },
  component: () => (
    <AuthCard title="Linket er udløbet" footer={<Link to="/admin/kunder" className="font-semibold text-primary hover:underline">Tilbage til admin</Link>}>
      <FormError>Linket til at logge ind som kunden virker kun én gang og i ét minut. Start igen fra kundens side i admin.</FormError>
    </AuthCard>
  ),
});
