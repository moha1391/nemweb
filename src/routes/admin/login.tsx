import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AuthCard, FormError } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { adminLogin, getAdminMe } from "@/functions/auth";

export const Route = createFileRoute("/admin/login")({
  beforeLoad: async () => {
    if (await getAdminMe()) throw redirect({ to: "/admin" });
  },
  component: AdminLogin,
});

function AdminLogin() {
  const nav = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [needsTotp, setNeedsTotp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await adminLogin({ data: { username, password, ...(needsTotp ? { totp } : {}) } });
      if (res.ok) return nav({ to: "/admin" });
      setNeedsTotp(res.needsTotp);
      setError(res.error);
    } catch {
      setError("Noget gik galt. Prøv igen.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard dark title="Administrator" subtitle="Log ind på NemWebs backend.">
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="username">Brugernavn</Label>
          <Input id="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Kodeord</Label>
          <PasswordInput id="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        {needsTotp && (
          <div className="space-y-1.5">
            <Label htmlFor="totp">Kode fra godkendelsesapp</Label>
            <Input id="totp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={totp} onChange={(e) => setTotp(e.target.value)} autoFocus />
          </div>
        )}
        {error && <FormError>{error}</FormError>}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Logger ind…" : "Log ind"}</Button>
      </form>
    </AuthCard>
  );
}
