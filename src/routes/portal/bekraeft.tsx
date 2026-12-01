import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { AuthCard, FormError } from "@/components/auth-card";
import { verifyEmailFn } from "@/functions/auth";

export const Route = createFileRoute("/portal/bekraeft")({
  validateSearch: z.object({ token: z.string().catch("") }),
  head: () => ({ meta: [{ title: "Bekræft e-mail – NemWeb" }, { name: "referrer", content: "no-referrer" }] }),
  loaderDeps: ({ search }) => ({ token: search.token }),
  loader: async ({ deps }) => {
    const res = deps.token ? await verifyEmailFn({ data: { token: deps.token } }).catch(() => ({ ok: false })) : { ok: false };
    if (res.ok) throw redirect({ to: "/portal/login", search: { bekraeftet: true } });
    return res;
  },
  component: () => (
    <AuthCard title="Linket virker ikke" footer={<Link to="/portal/login" className="font-semibold text-primary hover:underline">Til log ind</Link>}>
      <FormError>Linket er udløbet eller allerede brugt. Log ind, så kan du få tilsendt et nyt.</FormError>
    </AuthCard>
  ),
});
