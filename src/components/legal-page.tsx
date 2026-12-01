import { MarketingShell } from "@/components/marketing-shell";

export function LegalPage({ title, sections }: { title: string; sections: [string, string][] }) {
  return (
    <MarketingShell>
      <article className="container-page max-w-3xl py-20">
        <h1 className="break-words text-[2rem] font-bold leading-tight sm:text-5xl">{title}</h1>
        <p className="mt-3 text-sm text-muted-foreground">Udkast – skal gennemgås juridisk før lancering.</p>
        {sections.map(([h, b]) => (
          <section key={h} className="mt-10">
            <h2 className="text-2xl font-bold">{h}</h2>
            <p className="mt-3 leading-relaxed text-muted-foreground">{b}</p>
          </section>
        ))}
      </article>
    </MarketingShell>
  );
}

export const legalHead = (title: string, description: string) => () => ({
  meta: [
    { title: `${title} – NemWeb` },
    { name: "description", content: description },
    { property: "og:title", content: `${title} – NemWeb` },
    { property: "og:description", content: description },
  ],
});
