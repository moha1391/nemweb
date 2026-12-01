import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { AuthCard, FormError } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { resetPasswordFn } from "@/functions/auth";

export const Route = createFileRoute("/portal/nyt-kodeord")({
  validateSearch: z.object({ token: z.string().catch("") }),
  head: () => ({ meta: [{ title: "Nyt kodeord – NemWeb" }, { name: "referrer", content: "no-referrer" }] }),
  component: Reset,
});

function Reset() {
  const { token } = Route.useSearch();
  const nav = useNavigate();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await resetPasswordFn({ data: { token, password } });
      if (res.ok) {
        if (!res.loggedIn) return nav({ to: "/portal/login", search: { nulstillet: true } });
        toast.success("Dit kodeord er gemt. Du er logget ind.");
        return nav({ to: "/portal" });
      }
      setError(res.error);
    } catch {
      setError("Linket er ugyldigt. Bed om et nyt.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthCard title="Vælg nyt kodeord" footer={<Link to="/portal/glemt-kodeord" className="font-semibold text-primary hover:underline">Bed om et nyt link</Link>}>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="password">Nyt kodeord</Label>
          <PasswordInput id="password" autoComplete="new-password" minLength={10} value={password} onChange={(e) => setPassword(e.target.value)} required />
          <p className="text-[13px] text-muted-foreground">Mindst 10 tegn.</p>
        </div>
        {error && <FormError>{error}</FormError>}
        <Button type="submit" className="w-full" disabled={busy || !token}>Gem kodeord</Button>
      </form>
    </AuthCard>
  );
}
