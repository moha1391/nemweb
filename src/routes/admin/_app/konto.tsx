import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import QRCode from "qrcode";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge, PageHeader, Panel } from "@/components/admin/ui";
import { FormError } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { adminConfirmTotp, adminDisableTotp, adminStartTotp } from "@/functions/auth";

export const Route = createFileRoute("/admin/_app/konto")({
  head: () => ({ meta: [{ title: "Superadmin – NemWeb admin" }] }),
  component: Account,
});

function Account() {
  const { me } = Route.useRouteContext();
  const router = useRouter();
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    const { secret, uri } = await adminStartTotp();
    setSetup({ secret, qr: await QRCode.toDataURL(uri, { margin: 1, width: 200 }) });
    setError(null);
  };
  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = setup ? await adminConfirmTotp({ data: { code } }) : await adminDisableTotp({ data: { code } });
    if (!res.ok) return setError(res.error);
    toast.success(setup ? "Totrinsbekræftelse er slået til." : "Totrinsbekræftelse er slået fra.");
    setSetup(null);
    setCode("");
    router.invalidate();
  };

  return (
    <>
      <PageHeader title="Min konto" description={`Logget ind som ${me.username} (${me.email}). Kodeordet skiftes ved at køre seed-scriptet med et nyt ADMIN_PASSWORD.`} />
      <Panel title="Totrinsbekræftelse (TOTP)" actions={me.totpEnabled ? <Badge tone="good">Slået til</Badge> : <Badge tone="warn">Slået fra</Badge>}>
        <div className="space-y-4 p-4 text-[14px]">
          <p className="text-muted-foreground">Med totrinsbekræftelse skal du ud over kodeordet indtaste en kode fra en app som Google Authenticator, 1Password eller Microsoft Authenticator.</p>
          {!me.totpEnabled && !setup && <Button onClick={start}><ShieldCheck className="h-4 w-4" /> Slå totrinsbekræftelse til</Button>}
          {setup && (
            <div className="flex flex-wrap items-start gap-6">
              <img src={setup.qr} alt="QR-kode til godkendelsesappen" width={200} height={200} className="rounded-lg bg-white p-2" />
              <div className="min-w-0 space-y-2">
                <p>1. Scan QR-koden i din godkendelsesapp.</p>
                <p className="text-muted-foreground">Eller indtast nøglen manuelt:</p>
                <code className="block break-all rounded-md bg-secondary px-3 py-2 font-mono text-[13px]">{setup.secret}</code>
                <p>2. Indtast den 6-cifrede kode, appen viser.</p>
              </div>
            </div>
          )}
          {(setup || me.totpEnabled) && (
            <form onSubmit={confirm} className="flex max-w-sm flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1 space-y-1.5">
                <Label htmlFor="code">{setup ? "Kode fra appen" : "Kode fra appen (for at slå det fra)"}</Label>
                <Input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
              </div>
              <Button type="submit" variant={setup ? "default" : "outline"}>{setup ? "Bekræft" : "Slå fra"}</Button>
            </form>
          )}
          {error && <FormError>{error}</FormError>}
        </div>
      </Panel>
    </>
  );
}
