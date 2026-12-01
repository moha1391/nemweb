import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { AuthCard, FormNotice } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { forgotPasswordFn } from "@/functions/auth";

export const Route = createFileRoute("/portal/glemt-kodeord")({
  head: () => ({ meta: [{ title: "Glemt kodeord – NemWeb" }] }),
  component: Forgot,
});

function Forgot() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await forgotPasswordFn({ data: { email } });
    } finally {
      setBusy(false);
      setSent(true);
    }
  };
  return (
    <AuthCard title="Glemt kodeord" subtitle="Vi sender dig et link til at vælge et nyt." footer={<Link to="/portal/login" className="font-semibold text-primary hover:underline">Tilbage til log ind</Link>}>
      {sent ? (
        <FormNotice>Hvis der findes en konto med {email}, har vi sendt et link. Det virker i en time.</FormNotice>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">E-mail</Label>
            <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>Send link</Button>
        </form>
      )}
    </AuthCard>
  );
}
