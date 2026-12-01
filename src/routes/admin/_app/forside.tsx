import { createFileRoute, Link } from "@tanstack/react-router";
import { ExternalLink, PencilRuler } from "lucide-react";
import { PageHeader, Panel } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { adminGetSettings } from "@/functions/admin";

// The way into the front page editor, which has its own full-screen page.
export const Route = createFileRoute("/admin/_app/forside")({
  head: () => ({ meta: [{ title: "Forside – NemWeb admin" }] }),
  loader: async () => {
    const { values } = await adminGetSettings();
    return { hasDraft: !!values["content.homeDraft"] || !!values["content.pagesDraft"], pages: values["content.pages"].map((p) => ({ slug: p.slug, title: p.title })) };
  },
  component: Forside,
});

function Forside() {
  const { hasDraft, pages } = Route.useLoaderData();
  return (
    <>
      <PageHeader title="Forside" description="NemWebs egen forside og sider (fx Om os): tekster, sektioner, rækkefølge og kundeudtalelser." />
      <Panel>
        <div className="flex flex-wrap items-center gap-5 p-6">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary"><PencilRuler className="h-7 w-7" /></span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Ret forsiden og siderne i editoren</p>
            <p className="text-[14px] text-muted-foreground">
              {hasDraft ? "Der er ændringer, som ikke er udgivet endnu. De venter i editoren." : "Alt er udgivet. Editoren åbner på sin egen side, så du ser hele forsiden."}
            </p>
            {pages.length > 0 && <p className="mt-1 text-[13px] text-muted-foreground">Sider: {pages.map((p) => `${p.title} (/${p.slug})`).join(", ")}</p>}
          </div>
          <div className="flex gap-2">
            <Button asChild variant="outline"><a href="/" target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /> Se forsiden</a></Button>
            <Button asChild><Link to="/admin/forside-editor">{hasDraft ? "Fortsæt i editoren" : "Åbn editoren"}</Link></Button>
          </div>
        </div>
      </Panel>
    </>
  );
}
