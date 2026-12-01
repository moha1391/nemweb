import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { AuthCard, FormError, FormNotice } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { customerSignup } from "@/functions/auth";

export const Route = createFileRoute("/portal/opret-konto")({
  head: () => ({ meta: [{ title: "Opret konto – NemWeb" }] }),
  component: Signup,
});

function Signup() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await customerSignup({ data: { name, email, password } });
      if (res.ok) setSent(true);
      else setError(res.error);
    } catch {
      setError("Tjek at e-mailen er skrevet rigtigt, og prøv igen.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard
      title="Opret konto"
      subtitle="Så kan du redigere din hjemmeside og se dit abonnement."
      footer={<>Har du allerede en konto? <Link to="/portal/login" className="font-semibold text-primary hover:underline">Log ind</Link></>}
    >
      {sent ? (
        <FormNotice>Tjek din indbakke. Vi har sendt et link til {email}, som du skal klikke på for at bekræfte din e-mail.</FormNotice>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="name">Navn</Label>
            <Input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="email">E-mail</Label>
            <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Kodeord</Label>
            <PasswordInput id="password" autoComplete="new-password" minLength={10} value={password} onChange={(e) => setPassword(e.target.value)} required />
            <p className="text-[13px] text-muted-foreground">Mindst 10 tegn.</p>
          </div>
          {error && <FormError>{error}</FormError>}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Opretter…" : "Opret konto"}</Button>
        </form>
      )}
    </AuthCard>
  );
}
