import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { FormError } from "@/components/auth-card";
import { changePasswordFn, sendPasswordLinkFn } from "@/functions/auth";
import { portalUpdateProfile } from "@/functions/portal";

export const Route = createFileRoute("/portal/_app/profil")({
  head: () => ({ meta: [{ title: "Profil – NemWeb" }] }),
  component: Profile,
});

function Profile() {
  const { me } = Route.useRouteContext();
  const router = useRouter();
  const [pwError, setPwError] = useState<string | null>(null);
  const [link, setLink] = useState<{ status: "idle" | "sending" | "sent" } | { status: "error"; error: string }>({ status: "idle" });
  const sendLink = async () => {
    setLink({ status: "sending" });
    const res = await sendPasswordLinkFn().catch(() => ({ ok: false as const, error: "Linket kunne ikke sendes. Prøv igen." }));
    setLink(res.ok ? { status: "sent" } : { status: "error", error: res.error });
  };

  const saveProfile = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await portalUpdateProfile({ data: { name: String(f.get("name")), company: String(f.get("company")), phone: String(f.get("phone")) } });
    toast.success("Profilen er gemt.");
    router.invalidate();
  };
  const savePassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    if (f.get("next") !== f.get("repeat")) return setPwError("De to nye kodeord er ikke ens.");
    const res = await changePasswordFn({ data: { current: String(f.get("current")), next: String(f.get("next")) } });
    if (!res.ok) return setPwError(res.error);
    setPwError(null);
    form.reset();
    toast.success("Dit kodeord er ændret. Andre enheder er logget ud.");
  };

  return (
    <div className="container-page max-w-2xl py-10">
      <h1 className="font-display text-3xl">Profil</h1>
      <form onSubmit={saveProfile} className="mt-8 space-y-4 rounded-2xl border border-border bg-card p-6">
        <h2 className="font-display text-lg">Dine oplysninger</h2>
        <div><Label>E-mail</Label><Input value={me.user.email} disabled /></div>
        <div><Label htmlFor="name">Navn</Label><Input id="name" name="name" defaultValue={me.user.name ?? ""} maxLength={120} autoComplete="name" /></div>
        <div><Label htmlFor="company">Virksomhed</Label><Input id="company" name="company" defaultValue={me.user.company ?? ""} maxLength={120} autoComplete="organization" /></div>
        <div><Label htmlFor="phone">Telefon</Label><Input id="phone" name="phone" defaultValue={me.user.phone ?? ""} maxLength={30} autoComplete="tel" /></div>
        <Button type="submit">Gem</Button>
      </form>
      {me.user.passwordSet ? (
        <form onSubmit={savePassword} className="mt-6 space-y-4 rounded-2xl border border-border bg-card p-6">
          <h2 className="font-display text-lg">Skift kodeord</h2>
          {pwError && <FormError>{pwError}</FormError>}
          <div><Label htmlFor="current">Nuværende kodeord</Label><PasswordInput id="current" name="current" required autoComplete="current-password" /></div>
          <div><Label htmlFor="next">Nyt kodeord (mindst 10 tegn)</Label><PasswordInput id="next" name="next" required minLength={10} autoComplete="new-password" /></div>
          <div><Label htmlFor="repeat">Gentag nyt kodeord</Label><PasswordInput id="repeat" name="repeat" required minLength={10} autoComplete="new-password" /></div>
          <Button type="submit" disabled={!!me.impersonatedBy}>Skift kodeord</Button>
          {me.impersonatedBy && <p className="text-[14px] text-muted-foreground">Kodeordet kan ikke ændres, mens du er logget ind som kunden.</p>}
        </form>
      ) : (
        <section className="mt-6 space-y-4 rounded-2xl border border-border bg-card p-6">
          <h2 className="font-display text-lg">Vælg et kodeord</h2>
          <p className="text-[15px] text-muted-foreground">Du har ikke valgt et kodeord endnu. Vi sender et link til <strong className="text-foreground">{me.user.email}</strong>, hvor du vælger det. Så kan du altid logge ind igen og rette din side.</p>
          {link.status === "error" && <FormError>{link.error}</FormError>}
          {link.status === "sent" ? (
            <p className="text-[15px] font-medium" role="status">Linket er sendt. Tjek din indbakke (og spam).</p>
          ) : (
            <Button type="button" onClick={sendLink} disabled={link.status === "sending" || !!me.impersonatedBy}>{link.status === "sending" ? "Sender…" : "Send link til at vælge kodeord"}</Button>
          )}
        </section>
      )}
    </div>
  );
}
