import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { AuthCard, FormError, FormNotice } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { customerLogin, getCustomerMe, resendVerificationFn } from "@/functions/auth";

export const Route = createFileRoute("/portal/login")({
  validateSearch: z.object({ bekraeftet: z.boolean().optional(), nulstillet: z.boolean().optional() }),
  beforeLoad: async () => {
    if (await getCustomerMe()) throw redirect({ to: "/portal" });
  },
  head: () => ({ meta: [{ title: "Log ind – NemWeb" }] }),
  component: PortalLogin,
});

function PortalLogin() {
  const nav = useNavigate();
  const search = Route.useSearch();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(search.bekraeftet ? "Din e-mail er bekræftet. Log ind herunder." : search.nulstillet ? "Dit kodeord er ændret. Log ind med det nye." : null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await customerLogin({ data: { email, password } });
      if (res.ok) return nav({ to: "/portal" });
      setError(res.error);
    } catch {
      setError("Noget gik galt. Prøv igen.");
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    await resendVerificationFn({ data: { email } });
    setError(null);
    setNotice("Hvis kontoen findes og ikke er bekræftet, har vi sendt et nyt link.");
  };

  return (
    <AuthCard
      title="Log ind"
      subtitle="Kundeportalen til din NemWeb-hjemmeside."
      footer={<>Ingen konto endnu? <Link to="/portal/opret-konto" className="font-semibold text-primary hover:underline">Opret konto</Link></>}
    >
      <form onSubmit={submit} className="space-y-4">
        {notice && <FormNotice>{notice}</FormNotice>}
        <div className="space-y-1.5">
          <Label htmlFor="email">E-mail</Label>
          <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Kodeord</Label>
            <Link to="/portal/glemt-kodeord" className="text-[13px] text-primary hover:underline">Glemt kodeord?</Link>
          </div>
          <PasswordInput id="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        {error && (
          <FormError>
            {error}
            {error.startsWith("Bekræft") && email && (
              <button type="button" onClick={resend} className="ml-1 font-semibold underline">Send linket igen</button>
            )}
          </FormError>
        )}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Logger ind…" : "Log ind"}</Button>
      </form>
    </AuthCard>
  );
}
